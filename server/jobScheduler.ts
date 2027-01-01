/**
 * Background Job Scheduler
 * Uses node-cron to schedule recurring tasks
 */

import cron, { type ScheduledTask as CronScheduledTask } from 'node-cron';
import * as jobService from './backgroundJobs.js';
import * as reportService from './reportScheduling.js';
import * as analyticsService from './apiUsageAnalytics.js';
import * as auditService from './userActivityAuditLog.js';
import * as notificationService from './webhookNotificationDelivery.js';

interface ScheduledTask {
  name: string;
  cronExpression: string;
  handler: () => Promise<void>;
  enabled: boolean;
}

const scheduledTasks: Map<string, CronScheduledTask> = new Map();

/**
 * Task: Generate Daily Reports
 * Runs every day at 2 AM
 */
async function generateDailyReports(): Promise<void> {
  console.log('[Scheduler] Starting daily report generation...');
  try {
    const dailyReports = reportService.getScheduledReportsByFrequency('daily');
    
    for (const report of dailyReports) {
      if (report.status === 'active') {
        const job = jobService.createJob(
          'report_generation',
          {
            reportId: report.id,
            userId: report.userId,
          },
          {
            priority: 'normal',
            maxAttempts: 3,
          }
        );
        
        console.log(`[Scheduler] Created report generation job: ${job.id} for report: ${report.id}`);
      }
    }
  } catch (error) {
    console.error('[Scheduler] Daily report generation failed:', error);
  }
}

/**
 * Task: Generate Weekly Reports
 * Runs every Monday at 3 AM
 */
async function generateWeeklyReports(): Promise<void> {
  console.log('[Scheduler] Starting weekly report generation...');
  try {
    const weeklyReports = reportService.getScheduledReportsByFrequency('weekly');
    
    for (const report of weeklyReports) {
      if (report.status === 'active') {
        const job = jobService.createJob(
          'report_generation',
          {
            reportId: report.id,
            userId: report.userId,
          },
          {
            priority: 'normal',
            maxAttempts: 3,
          }
        );
        
        console.log(`[Scheduler] Created weekly report job: ${job.id}`);
      }
    }
  } catch (error) {
    console.error('[Scheduler] Weekly report generation failed:', error);
  }
}

/**
 * Task: Generate Monthly Reports
 * Runs on the first day of each month at 4 AM
 */
async function generateMonthlyReports(): Promise<void> {
  console.log('[Scheduler] Starting monthly report generation...');
  try {
    const monthlyReports = reportService.getScheduledReportsByFrequency('monthly');
    
    for (const report of monthlyReports) {
      if (report.status === 'active') {
        const job = jobService.createJob(
          'report_generation',
          {
            reportId: report.id,
            userId: report.userId,
          },
          {
            priority: 'normal',
            maxAttempts: 3,
          }
        );
        
        console.log(`[Scheduler] Created monthly report job: ${job.id}`);
      }
    }
  } catch (error) {
    console.error('[Scheduler] Monthly report generation failed:', error);
  }
}

/**
 * Task: Generate Quarterly Reports
 * Runs on the first day of Q1, Q2, Q3, Q4 at 5 AM
 */
async function generateQuarterlyReports(): Promise<void> {
  console.log('[Scheduler] Starting quarterly report generation...');
  try {
    const quarterlyReports = reportService.getScheduledReportsByFrequency('quarterly');
    
    for (const report of quarterlyReports) {
      if (report.status === 'active') {
        const job = jobService.createJob(
          'report_generation',
          {
            reportId: report.id,
            userId: report.userId,
          },
          {
            priority: 'normal',
            maxAttempts: 3,
          }
        );
        
        console.log(`[Scheduler] Created quarterly report job: ${job.id}`);
      }
    }
  } catch (error) {
    console.error('[Scheduler] Quarterly report generation failed:', error);
  }
}

/**
 * Task: Process Notification Queue
 * Runs every 5 minutes
 */
async function processNotificationQueue(): Promise<void> {
  console.log('[Scheduler] Processing notification queue...');
  try {
    const stats = notificationService.getDeliveryStats();
    const pending = stats.pending + stats.retrying;
    if (pending === 0) {
      console.log('[Scheduler] No pending notifications');
      return;
    }
    // Delivery records are delivered per-record via notification_delivery
    // jobs (see jobHandlers). There is no API to enumerate pending records
    // across users, so log the real backlog instead of creating a batch
    // job that no handler could execute.
    console.warn(
      `[Scheduler] ${pending} notification(s) pending/retrying; ` +
        'they are delivered by per-record notification_delivery jobs'
    );
  } catch (error) {
    console.error('[Scheduler] Notification queue processing failed:', error);
  }
}

/**
 * Task: Cleanup Old API Metrics
 * Runs daily at 1 AM
 */
async function cleanupOldMetrics(): Promise<void> {
  console.log('[Scheduler] Cleaning up old API metrics...');
  try {
    const job = jobService.createJob(
      'api_cleanup',
      {
        daysOld: 90, // Keep 90 days of data
      },
      {
        priority: 'low',
        maxAttempts: 2,
      }
    );
    
    console.log(`[Scheduler] Created API cleanup job: ${job.id}`);
  } catch (error) {
    console.error('[Scheduler] API cleanup failed:', error);
  }
}

/**
 * Task: Cleanup Old Audit Logs
 * Runs daily at 1:30 AM
 */
async function cleanupOldAuditLogs(): Promise<void> {
  console.log('[Scheduler] Cleaning up old audit logs...');
  try {
    const job = jobService.createJob(
      'audit_cleanup',
      {
        daysOld: 365, // Keep 1 year of audit logs
      },
      {
        priority: 'low',
        maxAttempts: 2,
      }
    );
    
    console.log(`[Scheduler] Created audit cleanup job: ${job.id}`);
  } catch (error) {
    console.error('[Scheduler] Audit cleanup failed:', error);
  }
}

/**
 * Task: Detect Suspicious Activity
 * Runs every 30 minutes
 */
async function detectSuspiciousActivity(): Promise<void> {
  console.log('[Scheduler] Analyzing for suspicious activity...');
  try {
    const recentLogs = auditService.getAuditLogs({ limit: 1000 });
    const userIds = Array.from(new Set(recentLogs.map((log) => log.userId)));

    let flagged = 0;
    for (const userId of userIds) {
      const result = auditService.detectSuspiciousActivity(userId);
      if (!result.suspicious) continue;
      flagged++;
      auditService.logAuditEntry(
        userId,
        'security_event',
        { type: 'security', id: String(userId) },
        {
          status: 'success',
          severity: result.severity,
          details: {
            event: 'suspicious_activity_detected',
            reason: result.reason,
            eventCount: result.events.length,
          },
        }
      );
    }
    console.log(`[Scheduler] Suspicious activity check complete: ${flagged} user(s) flagged`);
  } catch (error) {
    console.error('[Scheduler] Suspicious activity detection failed:', error);
  }
}

/**
 * Task: Generate Analytics Summary
 * Runs daily at 6 AM
 */
async function generateAnalyticsSummary(): Promise<void> {
  console.log('[Scheduler] Generating analytics summary...');
  try {
    const summary = analyticsService.generateDailySummary();
    
    console.log('[Scheduler] Analytics summary generated:', {
      totalRequests: summary.totalRequests,
      successfulRequests: summary.successfulRequests,
      failedRequests: summary.failedRequests,
      averageResponseTime: summary.averageResponseTime,
    });
  } catch (error) {
    console.error('[Scheduler] Analytics summary generation failed:', error);
  }
}

/**
 * Register all scheduled tasks
 */
export function registerScheduledTasks(): void {
  const tasks: ScheduledTask[] = [
    {
      name: 'Daily Reports',
      cronExpression: '0 2 * * *', // 2 AM daily
      handler: generateDailyReports,
      enabled: true,
    },
    {
      name: 'Weekly Reports',
      cronExpression: '0 3 * * 1', // 3 AM Monday
      handler: generateWeeklyReports,
      enabled: true,
    },
    {
      name: 'Monthly Reports',
      cronExpression: '0 4 1 * *', // 4 AM first day of month
      handler: generateMonthlyReports,
      enabled: true,
    },
    {
      name: 'Quarterly Reports',
      cronExpression: '0 5 1 1,4,7,10 *', // 5 AM first day of Q1, Q2, Q3, Q4
      handler: generateQuarterlyReports,
      enabled: true,
    },
    {
      name: 'Notification Queue',
      cronExpression: '*/5 * * * *', // Every 5 minutes
      handler: processNotificationQueue,
      enabled: true,
    },
    {
      name: 'Cleanup Old Metrics',
      cronExpression: '0 1 * * *', // 1 AM daily
      handler: cleanupOldMetrics,
      enabled: true,
    },
    {
      name: 'Cleanup Old Audit Logs',
      cronExpression: '30 1 * * *', // 1:30 AM daily
      handler: cleanupOldAuditLogs,
      enabled: true,
    },
    {
      name: 'Detect Suspicious Activity',
      cronExpression: '*/30 * * * *', // Every 30 minutes
      handler: detectSuspiciousActivity,
      enabled: true,
    },
    {
      name: 'Analytics Summary',
      cronExpression: '0 6 * * *', // 6 AM daily
      handler: generateAnalyticsSummary,
      enabled: true,
    },
  ];

  console.log('[Scheduler] Registering scheduled tasks...');

  for (const task of tasks) {
    if (task.enabled) {
      try {
        const scheduledTask = cron.schedule(task.cronExpression, async () => {
          console.log(`[Scheduler] Executing task: ${task.name}`);
          try {
            await task.handler();
          } catch (error) {
            console.error(`[Scheduler] Task failed: ${task.name}`, error);
          }
        });

        scheduledTasks.set(task.name, scheduledTask);
        console.log(`[Scheduler] ✓ Registered: ${task.name} (${task.cronExpression})`);
      } catch (error) {
        console.error(`[Scheduler] Failed to register task: ${task.name}`, error);
      }
    }
  }

  console.log(`[Scheduler] Total tasks registered: ${scheduledTasks.size}`);
}

/**
 * Stop all scheduled tasks
 */
export function stopAllScheduledTasks(): void {
  console.log('[Scheduler] Stopping all scheduled tasks...');
  
  for (const [name, task] of scheduledTasks) {
    task.stop();
    console.log(`[Scheduler] ✓ Stopped: ${name}`);
  }
  
  scheduledTasks.clear();
  console.log('[Scheduler] All tasks stopped');
}

/**
 * Get scheduled tasks status
 */
export function getScheduledTasksStatus(): Array<{ name: string; enabled: boolean }> {
  return Array.from(scheduledTasks.entries()).map(([name]) => ({
    name,
    enabled: true,
  }));
}

/**
 * Pause a scheduled task
 */
export function pauseScheduledTask(taskName: string): boolean {
  const task = scheduledTasks.get(taskName);
  if (task) {
    task.stop();
    console.log(`[Scheduler] Paused: ${taskName}`);
    return true;
  }
  return false;
}

/**
 * Resume a scheduled task
 */
export function resumeScheduledTask(taskName: string): boolean {
  const task = scheduledTasks.get(taskName);
  if (task) {
    task.start();
    console.log(`[Scheduler] Resumed: ${taskName}`);
    return true;
  }
  return false;
}
