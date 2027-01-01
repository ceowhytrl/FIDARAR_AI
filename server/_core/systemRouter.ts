import { z } from "zod";
import { notifyOwner } from "./notification.js";
import { adminProcedure, publicProcedure, router } from "./trpc.js";
import {
  isAiConfigured,
  isAuthConfigured,
  isDatabaseConfigured,
  isPaymentConfigured,
  isSslCommerzConfigured,
  isStripeConfigured,
} from "./env.js";

export const systemRouter = router({
  health: publicProcedure
    .input(
      z
        .object({
          timestamp: z.number().min(0, "timestamp cannot be negative"),
        })
        .optional()
    )
    .query(() => ({
      ok: true,
      service: "fidarar-ai",
      timestamp: new Date().toISOString(),
    })),

  /**
   * Honest feature status so the UI can label demo / not-configured
   * states instead of pretending everything is live.
   */
  status: publicProcedure.query(() => ({
    database: isDatabaseConfigured(),
    auth: isAuthConfigured(),
    ai: isAiConfigured() ? ("live" as const) : ("demo" as const),
    payments: {
      configured: isPaymentConfigured(),
      stripe: isStripeConfigured(),
      sslcommerz: isSslCommerzConfigured(),
    },
  })),

  notifyOwner: adminProcedure
    .input(
      z.object({
        title: z.string().min(1, "title is required"),
        content: z.string().min(1, "content is required"),
      })
    )
    .mutation(async ({ input }) => {
      const delivered = await notifyOwner(input);
      return {
        success: delivered,
      } as const;
    }),
});
