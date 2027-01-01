/**
 * tRPC Router for Custom Report Scheduling
 */

import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc.js";
import * as reportService from "./reportScheduling.js";

function ownedReport(userId: number, reportId: string) {
  const report = reportService.getScheduledReport(reportId);
  return report && report.userId === userId ? report : null;
}

export const reportSchedulingRouter = router({
  // Create scheduled report
  createScheduledReport: protectedProcedure
    .input(
      z.object({
        name: z.string(),
        reportType: z.enum(["activity", "revenue", "performance", "team", "custom"]),
        frequency: z.enum(["once", "daily", "weekly", "monthly", "quarterly"]),
        recipients: z.array(z.string()),
        metrics: z.array(z.string()).optional(),
        filters: z.record(z.string(), z.unknown()).optional(),
        template: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const report = reportService.createScheduledReport({
        userId: ctx.user.id,
        name: input.name,
        description: "",
        type: input.reportType,
        frequency: input.frequency,
        recipients: input.recipients,
        metrics: input.metrics ?? [],
        filters: input.filters,
        template: input.template,
      });
      return report;
    }),

  // Get user's scheduled reports
  getScheduledReports: protectedProcedure.query(async ({ ctx }) => {
    const reports = reportService.getUserScheduledReports(ctx.user.id);
    return reports;
  }),

  // Get report details
  getReportDetails: protectedProcedure
    .input(z.object({ reportId: z.string() }))
    .query(async ({ ctx, input }) => {
      return ownedReport(ctx.user.id, input.reportId);
    }),

  // Update scheduled report
  updateScheduledReport: protectedProcedure
    .input(
      z.object({
        reportId: z.string(),
        name: z.string().optional(),
        frequency: z.enum(["once", "daily", "weekly", "monthly", "quarterly"]).optional(),
        recipients: z.array(z.string()).optional(),
        metrics: z.array(z.string()).optional(),
        filters: z.record(z.string(), z.unknown()).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (!ownedReport(ctx.user.id, input.reportId)) return null;
      const updated = reportService.updateScheduledReport(input.reportId, {
        name: input.name,
        frequency: input.frequency,
        recipients: input.recipients,
        metrics: input.metrics,
        filters: input.filters,
      });
      return updated;
    }),

  // Delete scheduled report
  deleteScheduledReport: protectedProcedure
    .input(z.object({ reportId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      if (!ownedReport(ctx.user.id, input.reportId)) return { success: false };
      return { success: reportService.deleteScheduledReport(input.reportId) };
    }),

  // Get report history
  getReportHistory: protectedProcedure
    .input(
      z.object({
        reportId: z.string(),
        limit: z.number().default(10),
      })
    )
    .query(async ({ ctx, input }) => {
      if (!ownedReport(ctx.user.id, input.reportId)) return [];
      return reportService.getReportHistory(input.reportId, input.limit);
    }),

  // Generate report manually
  generateReportManually: protectedProcedure
    .input(z.object({ reportId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const scheduled = ownedReport(ctx.user.id, input.reportId);
      if (!scheduled) return null;
      // Creates a pending generated-report record; metric computation and
      // delivery happen in the job handler, so metrics start empty and
      // deliveryStatus stays "pending" until then.
      return reportService.generateReport({
        userId: ctx.user.id,
        scheduledReportId: scheduled.id,
        name: scheduled.name,
        type: scheduled.type,
        metrics: {},
        deliveryChannels: scheduled.recipients.length > 0 ? ["email"] : [],
      });
    }),

  // Get available templates
  getReportTemplates: protectedProcedure.query(async () => {
    const templates = reportService.getAvailableTemplates();
    return templates;
  }),

  // Get report statistics
  getReportStats: protectedProcedure.query(async ({ ctx }) => {
    const stats = reportService.getReportStatistics(ctx.user.id);
    return stats;
  }),
});
