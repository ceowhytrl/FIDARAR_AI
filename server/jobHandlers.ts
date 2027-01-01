/**
 * Background Job Handlers
 * Implements specific handlers for different job types.
 *
 * Honesty notes:
 * - Only "activity" reports have a real data source here (the audit log).
 *   Other report types fail with a not-configured error instead of
 *   generating random numbers and emailing them to recipients.
 * - Notification delivery really sends email (when SMTP is configured via
 *   EmailService) and webhooks (HTTP POST). Push/SMS have no provider
 *   configured, so they fail honestly instead of simulating success.
 */

import { BackgroundJob, registerJobHandler } from './backgroundJobs.js';
import * as reportService from './reportScheduling.js';
import * as notificationService from './webhookNotificationDelivery.js';
import type { NotificationDeliveryRecord } from './webhookNotificationDelivery.js';
import * as analyticsService from './apiUsageAnalytics.js';
import * as auditService from './userActivityAuditLog.js';
import { getEmailService } from './emailService.js';

/**
 * Report Generation Handler
 */
export async function handleReportGeneration(job: BackgroundJob): Promise<void> {
  const { reportId } = job.data as { reportId: string; userId?: number };

  console.log(`[JobHandler] Generating report: ${reportId}`);

  const report = reportService.getScheduledReport(reportId);
  if (!report) {
    throw new Error('Scheduled report not found');
  }
  const userId = report.userId;

  try {
    let reportData: Record<string, unknown>;
    switch (report.type) {
      case 'activity':
        reportData = generateActivityReport(userId);
        break;
      default:
        throw new Error(
          `Report type "${report.type}" is not configured: no data source is wired up for it`
        );
    }

    const generated = reportService.generateReport({
      userId,
      scheduledReportId: report.id,
      name: report.name,
      type: report.type,
      metrics: reportData,
      deliveryChannels: report.recipients.length > 0 ? ['email'] : [],
    });

    // Queue a delivery record per recipient. This only queues; actual
    // sending happens in handleNotificationDelivery, so log it as queued.
    for (const recipient of report.recipients) {
      const notification = notificationService.createNotification({
        channels: ['email'],
        recipient,
        subject: `রিপোর্ট: ${report.name}`,
        message: `আপনার ${report.name} রিপোর্ট প্রস্তুত।`,
        metadata: { userId, reportId, generatedReportId: generated.id },
      });
      console.log(`[JobHandler] Queued report email record: ${notification.id}`);
    }

    auditService.logAuditEntry(
      userId,
      'create',
      { type: 'report', id: reportId, name: report.name },
      {
        status: 'success',
        severity: 'info',
        details: {
          event: 'report_generated',
          reportType: report.type,
          recipientCount: report.recipients.length,
        },
      }
    );

    console.log(`[JobHandler] Report generation completed: ${reportId}`);
  } catch (error) {
    console.error(`[JobHandler] Report generation failed: ${reportId}`, error);

    auditService.logAuditEntry(
      userId,
      'error',
      { type: 'report', id: reportId },
      {
        status: 'failure',
        severity: 'warning',
        details: { event: 'report_generation_failed', reportType: report.type },
        errorMessage: 'Report generation failed',
      }
    );

    throw new Error('Report generation failed');
  }
}

/**
 * Notification Delivery Handler
 */
export async function handleNotificationDelivery(job: BackgroundJob): Promise<void> {
  const { notificationId, userId } = job.data as {
    notificationId: string;
    userId: number;
  };

  console.log(`[JobHandler] Delivering notification: ${notificationId}`);

  const notification = notificationService.getDeliveryStatus(notificationId);
  if (!notification) {
    throw new Error('Notification not found');
  }

  try {
    notification.attempts++;
    notification.lastAttemptAt = new Date();
    notification.updatedAt = new Date();

    let delivered: boolean;
    switch (notification.channel) {
      case 'email':
        delivered = await deliverEmail(notification);
        break;
      case 'webhook':
        delivered = await deliverWebhook(notification);
        break;
      case 'push':
      case 'sms':
        // No push/SMS provider is configured; fail honestly.
        delivered = false;
        notification.failureReason = `${notification.channel} notifications are not configured`;
        break;
      default:
        delivered = false;
        notification.failureReason = 'Unknown delivery channel';
    }

    if (!delivered) {
      notification.status = 'failed';
      notification.updatedAt = new Date();
      throw new Error('Notification delivery failed');
    }

    notification.status = 'sent';
    notification.sentAt = new Date();
    notification.updatedAt = new Date();

    auditService.logAuditEntry(
      userId,
      'create',
      { type: 'notification', id: notificationId },
      {
        status: 'success',
        severity: 'info',
        details: { event: 'notification_delivered', channel: notification.channel },
      }
    );
  } catch (error) {
    console.error(`[JobHandler] Notification delivery failed: ${notificationId}`, error);

    auditService.logAuditEntry(
      userId,
      'error',
      { type: 'notification', id: notificationId },
      {
        status: 'failure',
        severity: 'warning',
        details: { event: 'notification_delivery_failed', channel: notification.channel },
        errorMessage: 'Notification delivery failed',
      }
    );

    throw new Error('Notification delivery failed');
  }
}

/**
 * API Cleanup Handler
 */
export async function handleAPICleanup(job: BackgroundJob): Promise<void> {
  const { daysOld } = job.data as { daysOld: number };

  console.log(`[JobHandler] Cleaning up API metrics older than ${daysOld} days`);

  try {
    const cleaned = analyticsService.cleanupOldMetrics(daysOld);
    console.log(`[JobHandler] Cleaned up ${cleaned} old API metrics`);
  } catch (error) {
    console.error('[JobHandler] API cleanup failed:', error);
    throw new Error('API cleanup failed');
  }
}

/**
 * Audit Cleanup Handler
 */
export async function handleAuditCleanup(job: BackgroundJob): Promise<void> {
  const { daysOld } = job.data as { daysOld: number };

  console.log(`[JobHandler] Cleaning up audit logs older than ${daysOld} days`);

  try {
    const cleaned = auditService.cleanupOldAuditLogs(daysOld);
    console.log(`[JobHandler] Cleaned up ${cleaned} old audit logs`);
  } catch (error) {
    console.error('[JobHandler] Audit cleanup failed:', error);
    throw new Error('Audit cleanup failed');
  }
}

// Helper functions

function generateActivityReport(userId: number): Record<string, unknown> {
  // Real data from the audit log; no invented metrics.
  const summary = auditService.getUserActivitySummary(userId);
  return {
    userId,
    period: new Date().toISOString(),
    totalActions: summary.totalActions,
    loginCount: summary.loginCount,
    failedLoginAttempts: summary.failedLoginAttempts,
    resourcesCreated: summary.resourcesCreated,
    resourcesDeleted: summary.resourcesDeleted,
    securityEvents: summary.securityEvents,
    lastActivity: summary.lastActivity?.toISOString() ?? null,
  };
}

async function deliverEmail(
  notification: NotificationDeliveryRecord
): Promise<boolean> {
  return getEmailService().sendEmail({
    to: notification.recipient,
    subject: notification.subject || 'Notification',
    html: `<p>${notification.content}</p>`,
  });
}

async function deliverWebhook(
  notification: NotificationDeliveryRecord
): Promise<boolean> {
  const url =
    typeof notification.metadata?.webhookUrl === 'string'
      ? notification.metadata.webhookUrl
      : notification.recipient;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    notification.failureReason = 'Webhook URL is not configured';
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    notification.failureReason = 'Webhook URL is not configured';
    return false;
  }

  const response = await fetch(parsed.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      notificationId: notification.notificationId,
      userId: notification.userId,
      channel: notification.channel,
      content: notification.content,
      timestamp: new Date().toISOString(),
      metadata: notification.metadata,
    }),
  });
  return response.ok;
}

// Register all handlers

export function registerAllHandlers(): void {
  registerJobHandler('report_generation', handleReportGeneration);
  registerJobHandler('notification_delivery', handleNotificationDelivery);
  registerJobHandler('api_cleanup', handleAPICleanup);
  registerJobHandler('audit_cleanup', handleAuditCleanup);

  console.log('[JobHandlers] All handlers registered');
}
