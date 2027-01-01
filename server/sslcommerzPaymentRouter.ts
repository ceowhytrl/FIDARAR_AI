/**
 * SSLCommerz Payment tRPC Router
 * Handles payment-related tRPC procedures.
 *
 * Errors shown to users are generic; provider/database detail stays in
 * server logs. Payment verification delegates to verifyPaymentResponse,
 * which confirms with SSLCommerz server-to-server before changing state.
 */

import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, publicProcedure, protectedProcedure } from "./_core/trpc.js";
import {
  createPaymentRequest,
  verifyPaymentResponse,
  getTransactionDetails,
  getUserTransactions,
  getSubscriptionPlans,
  getUserSubscription,
  cancelUserSubscription,
  SSLCOMMERZ_NOT_CONFIGURED_MESSAGE,
} from "./sslcommerz.js";

function toTrpcError(error: unknown, fallback: string): TRPCError {
  if (error instanceof TRPCError) return error;
  const message = error instanceof Error ? error.message : "";
  if (message === SSLCOMMERZ_NOT_CONFIGURED_MESSAGE) {
    return new TRPCError({ code: "PRECONDITION_FAILED", message });
  }
  if (message === "Subscription plan not found" || message === "Transaction not found") {
    return new TRPCError({ code: "NOT_FOUND", message });
  }
  // Known, user-safe messages produced by sslcommerz.ts.
  const safeMessages = [
    "This plan does not require a payment",
    "This plan cannot be purchased online yet",
    "Could not start the payment. Please try again.",
    "Payment service is not available right now",
    "Subscription service is not available right now",
  ];
  if (safeMessages.includes(message)) {
    return new TRPCError({ code: "PRECONDITION_FAILED", message });
  }
  return new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: fallback });
}

export const sslcommerzPaymentRouter = router({
  /**
   * Get all available subscription plans.
   * Empty list + configured=false when plans are not seeded / DB is down,
   * so the Pricing page can render politely instead of an error.
   */
  getPlans: publicProcedure.query(async () => {
    const { plans, configured, paymentConfigured } = await getSubscriptionPlans();
    return {
      success: true,
      plans,
      configured,
      paymentConfigured,
    };
  }),

  /**
   * Get user's current subscription
   */
  getSubscription: protectedProcedure.query(async ({ ctx }) => {
    try {
      const subscription = await getUserSubscription(ctx.user.id);
      return {
        success: true,
        subscription,
      };
    } catch (error) {
      console.error("Error getting subscription:", error);
      throw toTrpcError(error, "Failed to get subscription");
    }
  }),

  /**
   * Create payment request for subscription upgrade.
   * Returns only the SSLCommerz GatewayPageURL; credentials never leave
   * the server.
   */
  createPaymentRequest: protectedProcedure
    .input(
      z.object({
        planId: z.number(),
        customerPhone: z.string().max(20).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await createPaymentRequest(
          ctx.user.id,
          input.planId,
          ctx.user.email || "",
          ctx.user.name || "Customer",
          input.customerPhone || ""
        );
      } catch (error) {
        console.error("Error creating payment request:", error);
        throw toTrpcError(error, "Failed to start payment");
      }
    }),

  /**
   * Verify payment response from SSLCommerz.
   * Public by necessity (return/IPN flow), but the supplied status is not
   * trusted: state only changes after SSLCommerz validation API confirms.
   */
  verifyPayment: publicProcedure
    .input(
      z.object({
        tran_id: z.string(),
        status: z.string().optional(),
        val_id: z.string().optional(),
        amount: z.string().optional(),
        currency: z.string().optional(),
        verify_sign: z.string().optional(),
        verify_key: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      try {
        return await verifyPaymentResponse(input);
      } catch (error) {
        console.error("Error verifying payment:", error);
        throw toTrpcError(error, "Payment verification failed");
      }
    }),

  /**
   * Get transaction details (own transactions only)
   */
  getTransaction: protectedProcedure
    .input(
      z.object({
        transactionId: z.string(),
      })
    )
    .query(async ({ ctx, input }) => {
      try {
        const transaction = await getTransactionDetails(input.transactionId);

        if (transaction.userId !== ctx.user.id) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Transaction not found" });
        }

        return {
          success: true,
          transaction,
        };
      } catch (error) {
        console.error("Error getting transaction:", error);
        throw toTrpcError(error, "Failed to get transaction");
      }
    }),

  /**
   * Get user's transaction history
   */
  getTransactionHistory: protectedProcedure.query(async ({ ctx }) => {
    try {
      const transactions = await getUserTransactions(ctx.user.id);
      return {
        success: true,
        transactions,
      };
    } catch (error) {
      console.error("Error getting transaction history:", error);
      throw toTrpcError(error, "Failed to get transaction history");
    }
  }),

  /**
   * Cancel subscription (real database update)
   */
  cancelSubscription: protectedProcedure.mutation(async ({ ctx }) => {
    try {
      return await cancelUserSubscription(ctx.user.id);
    } catch (error) {
      console.error("Error cancelling subscription:", error);
      throw toTrpcError(error, "Failed to cancel subscription");
    }
  }),

  /**
   * Handle SSLCommerz IPN (Instant Payment Notification).
   * Same server-to-server validation as verifyPayment; an unverified IPN
   * changes nothing.
   */
  sslcommerzIPN: publicProcedure
    .input(z.record(z.string(), z.any()))
    .mutation(async ({ input }) => {
      try {
        return await verifyPaymentResponse(input);
      } catch (error) {
        console.error("Error handling IPN:", error);
        throw toTrpcError(error, "IPN processing failed");
      }
    }),
});
