/**
 * tRPC Router for Automated Reports
 * Exposes report scheduling and management via tRPC endpoints
 */

import { router, adminProcedure } from './_core/trpc.js';
import { getEmailService } from './emailService.js';
import { getReportScheduler, initializeReportScheduler } from './reportScheduler.js';
import { z } from 'zod';

export const reportRouter = router({
  // Get all scheduled reports (admin only)
  getAllReports: adminProcedure.query(async () => {
    const scheduler = getReportScheduler();
    if (!scheduler) {
      return [];
    }
    return scheduler.getAllScheduledReports();
  }),

  // Get specific report (admin only)
  getReport: adminProcedure
    .input(z.object({ reportId: z.string() }))
    .query(async ({ input }) => {
      const scheduler = getReportScheduler();
      if (!scheduler) {
        return null;
      }
      return scheduler.getScheduledReport(input.reportId);
    }),

  // Create new scheduled report (admin only)
  createReport: adminProcedure
    .input(
      z.object({
        name: z.string(),
        templateId: z.string(),
        frequency: z.enum(['daily', 'weekly', 'monthly', 'custom']),
        recipients: z.array(z.string().email()),
        enabled: z.boolean().optional(),
        includeAttachments: z.boolean().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const emailService = getEmailService();
      const scheduler = getReportScheduler() || initializeReportScheduler(emailService);

      const report = scheduler.createScheduledReport({
        id: `report_${Date.now()}`,
        name: input.name,
        templateId: input.templateId,
        frequency: input.frequency,
        recipients: input.recipients,
        enabled: input.enabled ?? true,
        includeAttachments: input.includeAttachments ?? true,
        nextRunAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      return report;
    }),

  // Update scheduled report (admin only)
  updateReport: adminProcedure
    .input(
      z.object({
        reportId: z.string(),
        updates: z.object({
          name: z.string().optional(),
          templateId: z.string().optional(),
          frequency: z.enum(['daily', 'weekly', 'monthly', 'custom']).optional(),
          recipients: z.array(z.string().email()).optional(),
          enabled: z.boolean().optional(),
          includeAttachments: z.boolean().optional(),
        }),
      })
    )
    .mutation(async ({ input }) => {
      const scheduler = getReportScheduler();
      if (!scheduler) {
        throw new Error('Report scheduler not initialized');
      }

      return scheduler.updateScheduledReport(input.reportId, input.updates);
    }),

  // Delete scheduled report (admin only)
  deleteReport: adminProcedure
    .input(z.object({ reportId: z.string() }))
    .mutation(async ({ input }) => {
      const scheduler = getReportScheduler();
      if (!scheduler) {
        throw new Error('Report scheduler not initialized');
      }

      return scheduler.deleteScheduledReport(input.reportId);
    }),

  // Trigger report immediately (admin only)
  triggerReportNow: adminProcedure
    .input(z.object({ reportId: z.string() }))
    .mutation(async ({ input }) => {
      const scheduler = getReportScheduler();
      if (!scheduler) {
        throw new Error('Report scheduler not initialized');
      }

      const success = await scheduler.triggerReportNow(input.reportId);
      return { success };
    }),

  // Get schedule status (admin only)
  getScheduleStatus: adminProcedure.query(async () => {

    const scheduler = getReportScheduler();
    if (!scheduler) {
      return null;
    }

    return scheduler.getScheduleStatus();
  }),

  // Get available email templates
  getEmailTemplates: adminProcedure.query(async () => {

    const emailService = getEmailService();
    return emailService.getAllTemplates();
  }),

  // Test email connection (admin only)
  testEmailConnection: adminProcedure.mutation(async () => {

    const emailService = getEmailService();
    const success = await emailService.testConnection();
    return { success };
  }),

  // Get email queue status (admin only)
  getEmailQueueStatus: adminProcedure.query(async () => {

    const emailService = getEmailService();
    return {
      queueSize: emailService.getQueueSize(),
      // Minimize exposure: recipients/subjects only, no email bodies.
      queuedEmails: emailService.getQueuedEmails().map((q) => ({
        to: q.options.to,
        subject: q.options.subject,
        retries: q.retries,
      })),
    };
  }),

  // Retry failed emails (admin only)
  retryFailedEmails: adminProcedure.mutation(async () => {

    const emailService = getEmailService();
    const retried = await emailService.retryFailedEmails();
    return { retried };
  }),
});
