/**
 * tRPC Router for User Activity Audit Log
 */

import { z } from "zod";
import { protectedProcedure, adminProcedure, router } from "./_core/trpc.js";
import { TRPCError } from "@trpc/server";
import type { AuditAction } from "./userActivityAuditLog.js";

const AUDIT_ACTIONS = [
  "login", "logout", "create", "read", "update", "delete", "export",
  "import", "share", "unshare", "download", "upload", "payment",
  "subscription", "permission_change", "settings_change", "api_call",
  "error", "security_event",
] as const;
import * as auditService from "./userActivityAuditLog.js";

export const auditLogRouter = router({
  // Log audit entry
  logEntry: protectedProcedure
    .input(
      z.object({
        action: z.enum(AUDIT_ACTIONS),
        resourceType: z.string(),
        resourceId: z.string(),
        resourceName: z.string().optional(),
        status: z.enum(["success", "failure", "partial", "pending"]).optional(),
        severity: z.enum(["info", "warning", "critical"]).optional(),
        details: z.record(z.string(), z.unknown()).optional(),
        duration: z.number().optional(),
        errorMessage: z.string().optional(),
        changedFields: z.record(z.string(), z.object({ before: z.unknown(), after: z.unknown() })).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const entry = auditService.logAuditEntry(
        ctx.user.id,
        input.action as AuditAction,
        {
          type: input.resourceType,
          id: input.resourceId,
          name: input.resourceName,
        },
        {
          status: input.status,
          severity: input.severity,
          details: input.details,
          ipAddress: ctx.req.ip,
          userAgent: ctx.req.headers["user-agent"],
          duration: input.duration,
          errorMessage: input.errorMessage,
          changedFields: input.changedFields,
        }
      );
      return entry;
    }),

  // Get audit logs with filtering
  getLogs: protectedProcedure
    .input(
      z.object({
        userId: z.number().optional(),
        action: z.enum(AUDIT_ACTIONS).optional(),
        status: z.enum(["success", "failure", "partial", "pending"]).optional(),
        severity: z.enum(["info", "warning", "critical"]).optional(),
        resourceType: z.string().optional(),
        from: z.date().optional(),
        to: z.date().optional(),
        limit: z.number().int().min(1).max(500).default(50),
        offset: z.number().int().min(0).default(0),
      })
    )
    .query(async ({ ctx, input }) => {
      // Non-admins may only read their own audit logs.
      const userId =
        ctx.user.role === "admin" ? input.userId : ctx.user.id;
      const logs = auditService.getAuditLogs({
        userId,
        action: input.action as AuditAction | undefined,
        status: input.status,
        severity: input.severity,
        resourceType: input.resourceType,
        dateRange: input.from && input.to ? { from: input.from, to: input.to } : undefined,
        limit: input.limit,
        offset: input.offset,
      });
      return logs;
    }),

  // Get user activity summary
  getUserActivitySummary: protectedProcedure
    .input(z.object({ userId: z.number() }))
    .query(async ({ ctx, input }) => {
      if (ctx.user.role !== "admin" && input.userId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Forbidden" });
      }
      const summary = auditService.getUserActivitySummary(input.userId);
      return summary;
    }),

  // Get audit statistics
  getStatistics: adminProcedure
    .input(
      z.object({
        from: z.date().optional(),
        to: z.date().optional(),
      })
    )
    .query(async ({ input }) => {
      const stats = auditService.getAuditStatistics(
        input.from && input.to ? { from: input.from, to: input.to } : undefined
      );
      return stats;
    }),

  // Get resource audit trail
  getResourceAuditTrail: adminProcedure
    .input(
      z.object({
        resourceType: z.string(),
        resourceId: z.string(),
        limit: z.number().int().min(1).max(500).default(50),
      })
    )
    .query(async ({ input }) => {
      const trail = auditService.getResourceAuditTrail(
        input.resourceType,
        input.resourceId,
        input.limit
      );
      return trail;
    }),

  // Detect suspicious activity
  detectSuspiciousActivity: adminProcedure
    .input(z.object({ userId: z.number() }))
    .query(async ({ input }) => {
      const result = auditService.detectSuspiciousActivity(input.userId);
      return result;
    }),

  // Export audit logs
  exportLogs: adminProcedure
    .input(
      z.object({
        userId: z.number().optional(),
        format: z.enum(["csv", "json"]).default("csv"),
      })
    )
    .query(async ({ input }) => {
      const exported = auditService.exportAuditLogs(
        { userId: input.userId },
        input.format
      );
      return { data: exported, format: input.format };
    }),

  // Get action statistics
  getActionStatistics: adminProcedure.query(async () => {
    const stats = auditService.getActionStatistics();
    return stats;
  }),

  // Compare user activity
  compareUserActivity: adminProcedure
    .input(z.object({ userIds: z.array(z.number()).max(100) }))
    .query(async ({ input }) => {
      const comparison = auditService.compareUserActivity(input.userIds);
      return comparison;
    }),

  // Cleanup old audit logs
  cleanupOldLogs: adminProcedure
    .input(z.object({ daysOld: z.number().int().min(30).max(3650).default(365) }))
    .mutation(async ({ input }) => {
      const cleaned = auditService.cleanupOldAuditLogs(input.daysOld);
      return { cleaned };
    }),
});
