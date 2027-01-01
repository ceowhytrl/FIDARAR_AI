/**
 * Payment tRPC Router
 * Handles payment operations for all gateways
 */

import { router, protectedProcedure } from "./_core/trpc.js";
import { z } from "zod";
import { getDb } from "./db.js";
import {
  stripeTransactions,
  bkashTransactions,
  nagadTransactions,
  rocketTransactions,
  paymentHistory,
  paymentMethods,
  refunds,
  subscriptionPlans,
} from "../drizzle/schema.js";
import { eq, desc, and } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { initiatePayment, verifyPayment } from "./paymentService.js";

async function requireDb() {
  const db = await getDb();
  if (!db) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Database is not configured",
    });
  }
  return db;
}

export const paymentRouter = router({
  /**
   * Get available subscription plans
   */
  getPlans: protectedProcedure.query(async () => {
    const db = await requireDb();
    try {
      const plans = await db.query.subscriptionPlans.findMany({
        where: (table) => eq(table.isActive, true),
      });

      return plans;
    } catch (error) {
      console.error("Error getting subscription plans:", error);
      if (error instanceof TRPCError) throw error;
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Payment operation failed. Please try again." });
    }
  }),

  /**
   * Initiate payment with selected gateway
   */
  initiatePayment: protectedProcedure
    .input(
      z.object({
        planId: z.number(),
        gateway: z.enum(["stripe", "sslcommerz", "bkash", "nagad", "rocket"]),
        phoneNumber: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      if (
        (input.gateway === "bkash" || input.gateway === "nagad" || input.gateway === "rocket") &&
        !input.phoneNumber
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Phone number is required for this payment gateway",
        });
      }
      try {
        // Get plan details
        const plan = await db.query.subscriptionPlans.findFirst({
          where: eq(subscriptionPlans.id, input.planId),
        });

        if (!plan) {
          throw new Error("Plan not found");
        }

        // Initiate payment
        const paymentResponse = await initiatePayment({
          userId: ctx.user.id,
          amount: Number(plan.price),
          currency: plan.currency,
          planId: input.planId,
          gateway: input.gateway,
          description: `${plan.name} Subscription`,
        });

        if (!paymentResponse.success) {
          throw new TRPCError({ code: "BAD_REQUEST", message: paymentResponse.message || "Payment could not be initiated" });
        }

        // Store transaction record
        if (input.gateway === "stripe") {
          await db.insert(stripeTransactions).values({
            userId: ctx.user.id,
            stripePaymentIntentId: paymentResponse.transactionId,
            amount: plan.price,
            currency: plan.currency,
            status: "pending",
            planId: input.planId,
            description: `${plan.name} Subscription`,
          });
        } else if (input.gateway === "bkash") {
          await db.insert(bkashTransactions).values({
            userId: ctx.user.id,
            bkashPaymentId: paymentResponse.transactionId,
            amount: plan.price,
            currency: plan.currency,
            status: "pending",
            planId: input.planId,
            phoneNumber: input.phoneNumber ?? "",
          });
        } else if (input.gateway === "nagad") {
          await db.insert(nagadTransactions).values({
            userId: ctx.user.id,
            nagadPaymentId: paymentResponse.transactionId,
            amount: plan.price,
            currency: plan.currency,
            status: "pending",
            planId: input.planId,
            phoneNumber: input.phoneNumber ?? "",
          });
        } else if (input.gateway === "rocket") {
          await db.insert(rocketTransactions).values({
            userId: ctx.user.id,
            rocketPaymentId: paymentResponse.transactionId,
            amount: plan.price,
            currency: plan.currency,
            status: "pending",
            planId: input.planId,
            phoneNumber: input.phoneNumber ?? "",
          });
        }

        // Record in unified payment history
        await db.insert(paymentHistory).values({
          userId: ctx.user.id,
          gateway: input.gateway,
          transactionId: paymentResponse.transactionId,
          amount: plan.price,
          currency: plan.currency,
          status: "pending",
          planId: input.planId,
          description: `${plan.name} Subscription`,
        });

        return {
          success: true,
          transactionId: paymentResponse.transactionId,
          paymentUrl: paymentResponse.paymentUrl,
          clientSecret: paymentResponse.clientSecret,
          message: paymentResponse.message,
        };
      } catch (error) {
        console.error("Error initiating payment:", error);
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Payment operation failed. Please try again." });
      }
    }),

  /**
   * Verify payment status
   */
  verifyPaymentStatus: protectedProcedure
    .input(
      z.object({
        transactionId: z.string(),
        gateway: z.enum(["stripe", "sslcommerz", "bkash", "nagad", "rocket"]),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      try {
        const verifyResponse = await verifyPayment({
          transactionId: input.transactionId,
          gateway: input.gateway,
        });

        if (verifyResponse.success) {
          // Update transaction status
          await db
            .update(paymentHistory)
            .set({
              status: "completed",
              completedAt: new Date(),
            })
            .where(
              and(
                eq(paymentHistory.transactionId, input.transactionId),
                eq(paymentHistory.userId, ctx.user.id),
                eq(paymentHistory.gateway, input.gateway)
              )
            );
        }

        return verifyResponse;
      } catch (error) {
        console.error("Error verifying payment:", error);
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Payment operation failed. Please try again." });
      }
    }),

  /**
   * Get payment history
   */
  getPaymentHistory: protectedProcedure.query(async ({ ctx }) => {
    const db = await requireDb();
    try {
      const history = await db.query.paymentHistory.findMany({
        where: eq(paymentHistory.userId, ctx.user.id),
        orderBy: desc(paymentHistory.createdAt),
        limit: 50,
      });

      return history;
    } catch (error) {
      console.error("Error getting payment history:", error);
      if (error instanceof TRPCError) throw error;
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Payment operation failed. Please try again." });
    }
  }),

  /**
   * Get saved payment methods
   */
  getPaymentMethods: protectedProcedure.query(async ({ ctx }) => {
    const db = await requireDb();
    try {
      const methods = await db.query.paymentMethods.findMany({
        where: eq(paymentMethods.userId, ctx.user.id),
      });

      // Never return a full bank account number to the client.
      return methods.map((m) => ({
        ...m,
        accountNumber: m.accountNumber
          ? `****${m.accountNumber.slice(-4)}`
          : m.accountNumber,
      }));
    } catch (error) {
      console.error("Error getting payment methods:", error);
      if (error instanceof TRPCError) throw error;
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Payment operation failed. Please try again." });
    }
  }),

  /**
   * Add payment method
   */
  addPaymentMethod: protectedProcedure
    .input(
      z.object({
        type: z.enum(["card", "bkash", "nagad", "rocket", "bank_transfer"]),
        isDefault: z.boolean().optional(),
        cardLastFour: z.string().regex(/^\d{4}$/).optional(),
        cardBrand: z.string().optional(),
        cardExpiry: z.string().optional(),
        phoneNumber: z.string().optional(),
        bankName: z.string().optional(),
        accountNumber: z.string().optional(),
        accountHolder: z.string().optional(),
        stripePaymentMethodId: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      try {
        const result = await db.insert(paymentMethods).values({
          userId: ctx.user.id,
          type: input.type,
          isDefault: input.isDefault || false,
          cardLastFour: input.cardLastFour,
          cardBrand: input.cardBrand,
          cardExpiry: input.cardExpiry,
          phoneNumber: input.phoneNumber,
          bankName: input.bankName,
          accountNumber: input.accountNumber ? `****${input.accountNumber.slice(-4)}` : input.accountNumber,
          accountHolder: input.accountHolder,
          stripePaymentMethodId: input.stripePaymentMethodId,
        });

        return {
          success: true,
          message: "Payment method added successfully",
          methodId: Number(result[0].insertId),
        };
      } catch (error) {
        console.error("Error adding payment method:", error);
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Payment operation failed. Please try again." });
      }
    }),

  /**
   * Delete payment method
   */
  deletePaymentMethod: protectedProcedure
    .input(z.object({ methodId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      try {
        await db
          .delete(paymentMethods)
          .where(
            and(eq(paymentMethods.id, input.methodId), eq(paymentMethods.userId, ctx.user.id))
          );

        return {
          success: true,
          message: "Payment method deleted successfully",
        };
      } catch (error) {
        console.error("Error deleting payment method:", error);
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Payment operation failed. Please try again." });
      }
    }),

  /**
   * Request refund
   */
  requestRefund: protectedProcedure
    .input(
      z.object({
        paymentHistoryId: z.number(),
        reason: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      try {
        // Verify payment belongs to user
        const payment = await db.query.paymentHistory.findFirst({
          where: eq(paymentHistory.id, input.paymentHistoryId),
        });

        if (!payment || payment.userId !== ctx.user.id) {
          throw new Error("Payment not found");
        }

        // Create refund request
        const result = await db.insert(refunds).values({
          paymentHistoryId: input.paymentHistoryId,
          userId: ctx.user.id,
          amount: payment.amount,
          reason: input.reason,
          status: "pending",
        });

        return {
          success: true,
          message: "Refund request submitted successfully",
          refundId: Number(result[0].insertId),
        };
      } catch (error) {
        console.error("Error requesting refund:", error);
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Payment operation failed. Please try again." });
      }
    }),

  /**
   * Get refund history
   */
  getRefundHistory: protectedProcedure.query(async ({ ctx }) => {
    const db = await requireDb();
    try {
      const refundHistory = await db.query.refunds.findMany({
        where: eq(refunds.userId, ctx.user.id),
        orderBy: desc(refunds.createdAt),
        limit: 50,
      });

      return refundHistory;
    } catch (error) {
      console.error("Error getting refund history:", error);
      if (error instanceof TRPCError) throw error;
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Payment operation failed. Please try again." });
    }
  }),
});
