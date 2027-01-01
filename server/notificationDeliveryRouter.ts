/**
 * tRPC Router for Webhook Notification Delivery
 */

import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc.js";
import * as webhookDelivery from "./webhookNotificationDelivery.js";

const notificationService = webhookDelivery;

export const notificationDeliveryRouter = router({
  // Create notification
  createNotification: protectedProcedure
    .input(
      z.object({
        channels: z.array(z.enum(["email", "push", "sms", "webhook"])),
        recipient: z.string(),
        subject: z.string(),
        message: z.string(),
        metadata: z.record(z.string(), z.unknown()).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const notification = notificationService.createNotification({
        channels: input.channels,
        recipient: input.recipient,
        subject: input.subject,
        message: input.message,
        metadata: { ...input.metadata, userId: ctx.user.id }
      });
      return notification;
    }),

  // Get delivery status
  getDeliveryStatus: protectedProcedure
    .input(z.object({ notificationId: z.string() }))
    .query(async ({ ctx, input }) => {
      const status = notificationService.getDeliveryStatus(input.notificationId);
      // Only the owning user may see a delivery record.
      if (!status || status.userId !== ctx.user.id) return null;
      return status;
    }),

  // Get user delivery queue
  getUserDeliveryQueue: protectedProcedure.query(async ({ ctx }) => {
    const queue = notificationService.getUserDeliveryQueue(ctx.user.id);
    return queue;
  }),

  // Get delivery statistics
  getDeliveryStats: protectedProcedure.query(async ({ ctx }) => {
    const stats = notificationService.getDeliveryStatistics(ctx.user.id);
    return stats;
  }),

  // Retry failed delivery
  retryDelivery: protectedProcedure
    .input(z.object({ notificationId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const record = notificationService.getDeliveryStatus(input.notificationId);
      if (!record || record.userId !== ctx.user.id) return false;
      return notificationService.retryFailedDelivery(input.notificationId);
    }),

  // Get delivery history
  getDeliveryHistory: protectedProcedure
    .input(
      z.object({
        limit: z.number().default(50),
        offset: z.number().default(0),
      })
    )
    .query(async ({ ctx, input }) => {
      const history = webhookDelivery.getDeliveryHistory(ctx.user.id, input.limit, input.offset);
      return history;
    }),

  // Bulk create notifications
  bulkCreateNotifications: protectedProcedure
    .input(
      z.object({
        notifications: z.array(
          z.object({
            channels: z.array(z.enum(["email", "push", "sms", "webhook"])),
            recipient: z.string(),
            subject: z.string(),
            message: z.string(),
            metadata: z.record(z.string(), z.unknown()).optional(),
          })
        ),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const results = input.notifications.map((notif) =>
        notificationService.createNotification({
          channels: notif.channels,
          recipient: notif.recipient,
          subject: notif.subject,
          message: notif.message,
          metadata: { ...notif.metadata, userId: ctx.user.id }
        })
      );
      return { created: results.length, notifications: results };
    }),
});
