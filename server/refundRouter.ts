/**
 * Refund tRPC Router
 *
 * Online refunds are not available yet: refundSystem.processRefund only
 * simulates a refund, so this router no longer calls it or claims a
 * refund was submitted. Eligibility is checked against the real
 * transaction row (owner, status, date, amount); the refund itself
 * honestly reports that it cannot be done online yet.
 */

import { router, protectedProcedure, publicProcedure } from "./_core/trpc.js";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { getDb } from "./db.js";
import { refunds, sslcommerzTransactions } from "../drizzle/schema.js";
import { calculatePartialRefund } from "./refundSystem.js";

const MAX_REFUND_DAYS = 30;
const REFUND_NOT_AVAILABLE_MESSAGE =
  "অনলাইন রিফান্ড এখনো চালু হয়নি / Online refunds are not available yet. Please contact support with your transaction ID.";

async function findOwnTransaction(userId: number, transactionId: string) {
  const db = await getDb();
  if (!db) return { db: null, transaction: null };
  const rows = await db
    .select()
    .from(sslcommerzTransactions)
    .where(
      and(
        eq(sslcommerzTransactions.userId, userId),
        eq(sslcommerzTransactions.transactionId, transactionId)
      )
    )
    .limit(1);
  return { db, transaction: rows[0] ?? null };
}

function eligibilityFor(transaction: {
  status: string;
  completedAt: Date | null;
  createdAt: Date;
}) {
  if (transaction.status !== "completed") {
    return {
      eligible: false,
      reason: "শুধু সম্পন্ন পেমেন্টের রিফান্ড করা যায় / Only completed payments can be refunded",
      daysSincePurchase: null as number | null,
    };
  }
  const purchaseDate = transaction.completedAt ?? transaction.createdAt;
  const daysSincePurchase = Math.floor(
    (Date.now() - purchaseDate.getTime()) / (24 * 60 * 60 * 1000)
  );
  if (daysSincePurchase > MAX_REFUND_DAYS) {
    return {
      eligible: false,
      reason: `ক্রয়ের ৩০ দিন পর রিফান্ড পাওয়া যায় না / Refunds are not available more than 30 days after purchase`,
      daysSincePurchase,
    };
  }
  return { eligible: true, reason: undefined, daysSincePurchase };
}

export const refundRouter = router({
  /**
   * Request a refund. Eligibility is real; the refund execution is not
   * available online yet, so this never returns a fake refund id.
   */
  requestRefund: protectedProcedure
    .input(
      z.object({
        transactionId: z.string().min(1),
        reason: z.enum([
          "not_needed",
          "duplicate",
          "service_issue",
          "technical_issue",
          "other",
        ]),
        description: z.string().optional(),
        refundType: z.enum(["full", "partial"]).default("full"),
        usageDays: z.number().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      try {
        const { db, transaction } = await findOwnTransaction(
          ctx.user.id,
          input.transactionId
        );
        if (!db) {
          return {
            success: false,
            message: "রিফান্ড সেবা এখন পাওয়া যাচ্ছে না / Refund service is not available right now",
            eligible: false,
          };
        }
        if (!transaction) {
          return {
            success: false,
            message: "লেনদেন পাওয়া যায়নি / Transaction not found",
            eligible: false,
          };
        }

        const eligibility = eligibilityFor(transaction);
        if (!eligibility.eligible) {
          return {
            success: false,
            message: eligibility.reason,
            eligible: false,
          };
        }

        const originalAmount = parseFloat(transaction.amount.toString());
        const refundAmount =
          input.refundType === "partial" && input.usageDays
            ? calculatePartialRefund(
                originalAmount.toFixed(2),
                input.usageDays
              )
            : originalAmount.toFixed(2);

        return {
          success: false,
          message: REFUND_NOT_AVAILABLE_MESSAGE,
          eligible: true,
          refundAmount,
          currency: transaction.currency,
          status: "not_available" as const,
        };
      } catch (error) {
        console.error("[Refund Router] Error requesting refund:", error);
        return {
          success: false,
          message: "রিফান্ড অনুরোধ প্রক্রিয়াকরণে ত্রুটি / Could not process the refund request",
          eligible: false,
        };
      }
    }),

  /**
   * Check refund status from real refund rows (own refunds only).
   * Accepts the numeric refund id; anything else is honestly not found.
   */
  checkRefundStatus: protectedProcedure
    .input(z.object({ refundId: z.string().min(1) }))
    .query(async ({ input, ctx }) => {
      try {
        const numericId = Number(input.refundId);
        const db = await getDb();
        if (!db || !Number.isInteger(numericId) || numericId <= 0) {
          return {
            success: false,
            message:
              "রিফান্ড পাওয়া যায়নি / Refund not found. Online refund tracking is not available yet.",
          };
        }
        const rows = await db
          .select()
          .from(refunds)
          .where(
            and(eq(refunds.id, numericId), eq(refunds.userId, ctx.user.id))
          )
          .limit(1);
        const refund = rows[0] ?? null;
        if (!refund) {
          return {
            success: false,
            message: "রিফান্ড পাওয়া যায়নি / Refund not found",
          };
        }
        return {
          success: true,
          refundId: String(refund.id),
          status: refund.status,
          amount: refund.amount.toString(),
          message:
            refund.status === "completed"
              ? "রিফান্ড সম্পন্ন হয়েছে / Refund completed"
              : refund.status === "failed"
                ? "রিফান্ড ব্যর্থ হয়েছে / Refund failed"
                : "রিফান্ড প্রক্রিয়াধীন / Refund is pending",
        };
      } catch (error) {
        console.error("[Refund Router] Error checking refund status:", error);
        return {
          success: false,
          message: "রিফান্ড স্ট্যাটাস পেতে ব্যর্থ / Failed to get refund status",
        };
      }
    }),

  /**
   * Refund eligibility from the real transaction date (the
   * daysSincePurchase input is kept for compatibility but not trusted).
   */
  checkEligibility: protectedProcedure
    .input(
      z.object({
        transactionId: z.string().min(1),
        daysSincePurchase: z.number().min(0).optional(),
      })
    )
    .query(async ({ input, ctx }) => {
      try {
        const { transaction } = await findOwnTransaction(
          ctx.user.id,
          input.transactionId
        );
        if (!transaction) {
          return {
            eligible: false,
            reason: "লেনদেন পাওয়া যায়নি / Transaction not found",
            maxRefundDays: MAX_REFUND_DAYS,
            daysRemaining: 0,
          };
        }
        const eligibility = eligibilityFor(transaction);
        const days = eligibility.daysSincePurchase ?? MAX_REFUND_DAYS;
        return {
          eligible: eligibility.eligible,
          reason: eligibility.reason,
          maxRefundDays: MAX_REFUND_DAYS,
          daysRemaining: Math.max(0, MAX_REFUND_DAYS - days),
        };
      } catch (error) {
        console.error("[Refund Router] Error checking eligibility:", error);
        return {
          eligible: false,
          reason: "যোগ্যতা পরীক্ষায় ত্রুটি / Could not check eligibility",
          maxRefundDays: MAX_REFUND_DAYS,
          daysRemaining: 0,
        };
      }
    }),

  /**
   * Calculate a partial refund amount (pure arithmetic on the amount
   * the caller supplies; this does not claim a refund will be paid).
   */
  calculatePartialRefund: publicProcedure
    .input(
      z.object({
        originalAmount: z.string(),
        usageDays: z.number().min(0),
        totalSubscriptionDays: z.number().positive().default(30),
      })
    )
    .query(async ({ input }) => {
      const original = parseFloat(input.originalAmount);
      if (!Number.isFinite(original) || original <= 0) {
        return {
          success: false,
          message: "অবৈধ পরিমাণ / Invalid amount",
        };
      }
      const refundAmount = calculatePartialRefund(
        original.toFixed(2),
        input.usageDays,
        input.totalSubscriptionDays
      );
      const dailyRate = (original / input.totalSubscriptionDays).toFixed(2);
      return {
        success: true,
        originalAmount: original.toFixed(2),
        usageDays: input.usageDays,
        refundAmount,
        dailyRate,
        message: `${input.usageDays} দিনের ব্যবহারের পর ${refundAmount} টাকা রিফান্ড পাবেন`,
      };
    }),

  /**
   * Refund policy information, with an honest availability flag.
   */
  getRefundPolicy: publicProcedure.query(() => {
    return {
      maxRefundDays: MAX_REFUND_DAYS,
      onlineRefundAvailable: false,
      refundableItems: ["সাবস্ক্রিপশন", "প্রিমিয়াম ফিচার"],
      nonRefundableItems: ["ডাউনলোড করা কন্টেন্ট", "ব্যবহৃত ক্রেডিট"],
      partialRefundPolicy:
        "আংশিক ব্যবহারের জন্য দৈনিক হারে রিফান্ড পাওয়া যায়",
      processingTime: "৩-৫ কর্মদিবস",
      refundMethod: "মূল পেমেন্ট পদ্ধতিতে রিফান্ড করা হয়",
    };
  }),
});
