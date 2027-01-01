import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { desc, eq } from "drizzle-orm";
import { protectedProcedure, router } from "./_core/trpc.js";
import { getDb } from "./db.js";
import {
  paymentMethods,
  sslcommerzTransactions,
  stripeCustomers,
  subscriptionPlans,
  userSubscriptions,
} from "../drizzle/schema.js";
import { getStripeClient } from "./stripeRouter.js";

// Subscription tier definitions
export const SUBSCRIPTION_TIERS = {
  free: {
    id: "free",
    name: "ফ্রি / Free",
    description: "মৌলিক বৈশিষ্ট্য / Basic features",
    price: 0,
    features: {
      images: "সীমাহীন / Unlimited",
      imageQuality: "উচ্চ / High",
      videoDuration: "৮ সেকেন্ড / 8 seconds",
      videoQuality: "480p",
      videosPerDay: 3,
      documentAnalysis: true,
      voiceFeatures: true,
      encryption: true,
      translation: true,
      prioritySupport: false,
    },
  },
  pro: {
    id: "pro",
    name: "প্রো / Pro",
    description: "উন্নত বৈশিষ্ট্য / Advanced features",
    price: 999, // $9.99 per month
    features: {
      images: "সীমাহীন / Unlimited",
      imageQuality: "অতি উচ্চ / Ultra High",
      videoDuration: "১০ সেকেন্ড / 10 seconds",
      videoQuality: "720p",
      videosPerDay: 10,
      documentAnalysis: true,
      voiceFeatures: true,
      encryption: true,
      translation: true,
      prioritySupport: true,
    },
  },
  premium: {
    id: "premium",
    name: "প্রিমিয়াম / Premium",
    description: "সর্বোচ্চ বৈশিষ্ট্য / Maximum features",
    price: 2999, // $29.99 per month
    features: {
      images: "সীমাহীন / Unlimited",
      imageQuality: "সর্বোচ্চ / Maximum",
      videoDuration: "৬০ সেকেন্ড / 60 seconds",
      videoQuality: "1080p",
      videosPerDay: -1, // unlimited
      documentAnalysis: true,
      voiceFeatures: true,
      encryption: true,
      translation: true,
      prioritySupport: true,
      customBranding: true,
      apiAccess: true,
    },
  },
};

/**
 * Subscription router.
 *
 * Honesty rules:
 * - A paid tier is only ever activated by a verified payment (see
 *   sslcommerz.ts / Stripe checkout). upgradeSubscription therefore
 *   refuses paid tiers and points the user at the payment page instead
 *   of returning fake success.
 * - Downgrade to free and cancellation write to the database for real.
 * - Billing history and payment methods come from real rows.
 */

type TierId = "free" | "pro" | "premium";

const PAID_UPGRADE_MESSAGE =
  "পেইড প্ল্যান চালু করতে আগে পেমেন্ট সম্পন্ন করুন / A paid plan needs a completed payment first. Please use the payment page to upgrade.";

async function getCurrentPlanSlug(userId: number): Promise<{
  slug: TierId;
  configured: boolean;
  subscription: typeof userSubscriptions.$inferSelect | null;
}> {
  const db = await getDb();
  if (!db) return { slug: "free", configured: false, subscription: null };
  const subs = await db
    .select()
    .from(userSubscriptions)
    .where(eq(userSubscriptions.userId, userId))
    .limit(1);
  const subscription = subs[0] ?? null;
  if (
    !subscription ||
    subscription.status !== "active" ||
    (subscription.endDate && subscription.endDate < new Date())
  ) {
    return { slug: "free", configured: true, subscription };
  }
  const plans = await db
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.id, subscription.planId))
    .limit(1);
  const slug = plans[0]?.slug;
  return {
    slug: slug === "pro" || slug === "premium" ? slug : "free",
    configured: true,
    subscription,
  };
}

/** Real downgrade to free: point the subscription at the free plan when
 *  one is seeded, otherwise cancel the paid subscription row. */
async function downgradeToFree(userId: number): Promise<void> {
  const db = await getDb();
  if (!db) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Subscription service is not available right now",
    });
  }
  const subs = await db
    .select()
    .from(userSubscriptions)
    .where(eq(userSubscriptions.userId, userId))
    .limit(1);
  const subscription = subs[0] ?? null;
  if (!subscription || subscription.status !== "active") {
    return; // Already on free; nothing to change.
  }
  const freePlans = await db
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.slug, "free"))
    .limit(1);
  const freePlan = freePlans[0] ?? null;
  if (freePlan) {
    await db
      .update(userSubscriptions)
      .set({
        planId: freePlan.id,
        status: "active",
        endDate: null,
        nextBillingDate: null,
        autoRenew: false,
      })
      .where(eq(userSubscriptions.userId, userId));
  } else {
    await db
      .update(userSubscriptions)
      .set({ status: "cancelled", autoRenew: false })
      .where(eq(userSubscriptions.userId, userId));
  }
}

export const subscriptionRouter = router({
  /**
   * Get all subscription tiers (feature definitions)
   */
  getTiers: protectedProcedure.query(() => {
    return {
      tiers: Object.values(SUBSCRIPTION_TIERS),
      currency: "USD",
    };
  }),

  /**
   * Get current user subscription from the database.
   * No subscription row (or no database) means the free tier.
   */
  getCurrentSubscription: protectedProcedure.query(async ({ ctx }) => {
    try {
      const { slug, configured, subscription } = await getCurrentPlanSlug(
        ctx.user.id
      );
      const tier = SUBSCRIPTION_TIERS[slug];
      return {
        tier: tier.id,
        tierName: tier.name,
        features: tier.features,
        startDate: subscription?.startDate ?? null,
        renewalDate:
          slug === "free" ? null : (subscription?.nextBillingDate ?? null),
        isActive: true,
        configured,
      };
    } catch (error) {
      console.error("Failed to get subscription:", error);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "সাবস্ক্রিপশন তথ্য পেতে ব্যর্থ / Failed to get subscription",
      });
    }
  }),

  /**
   * Upgrade subscription.
   * Paid tiers require a verified payment, so this endpoint never
   * activates them directly. Switching to free is a real downgrade.
   */
  upgradeSubscription: protectedProcedure
    .input(
      z.object({
        tierId: z.enum(["free", "pro", "premium"]),
        billingCycle: z.enum(["monthly", "yearly"]).default("monthly"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const tier = SUBSCRIPTION_TIERS[input.tierId];
      if (input.tierId !== "free") {
        const { slug } = await getCurrentPlanSlug(ctx.user.id);
        if (slug === input.tierId) {
          return {
            success: true,
            tier: tier.id,
            tierName: tier.name,
            billingCycle: input.billingCycle,
            message: `আপনি ইতিমধ্যে ${tier.name} প্ল্যানে আছেন / You are already on the ${tier.name} plan`,
          };
        }
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: PAID_UPGRADE_MESSAGE,
        });
      }
      await downgradeToFree(ctx.user.id);
      return {
        success: true,
        tier: tier.id,
        tierName: tier.name,
        billingCycle: input.billingCycle,
        message: `${tier.name} প্ল্যানে পরিবর্তন করা হয়েছে / Switched to the ${tier.name} plan`,
      };
    }),

  /**
   * Downgrade subscription. Downgrading to free writes to the database;
   * moving between paid tiers needs the payment flow.
   */
  downgradeSubscription: protectedProcedure
    .input(z.object({ tierId: z.enum(["free", "pro", "premium"]) }))
    .mutation(async ({ ctx, input }) => {
      const tier = SUBSCRIPTION_TIERS[input.tierId];
      const { slug } = await getCurrentPlanSlug(ctx.user.id);
      if (slug === input.tierId) {
        return {
          success: true,
          tier: tier.id,
          tierName: tier.name,
          message: `আপনি ইতিমধ্যে ${tier.name} প্ল্যানে আছেন / You are already on the ${tier.name} plan`,
        };
      }
      if (input.tierId !== "free") {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: PAID_UPGRADE_MESSAGE,
        });
      }
      await downgradeToFree(ctx.user.id);
      return {
        success: true,
        tier: tier.id,
        tierName: tier.name,
        message: `${tier.name} এ ডাউনগ্রেড সফল / Successfully downgraded to ${tier.name}`,
      };
    }),

  /**
   * Cancel subscription (real database update)
   */
  cancelSubscription: protectedProcedure.mutation(async ({ ctx }) => {
    const db = await getDb();
    if (!db) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Subscription service is not available right now",
      });
    }
    const subs = await db
      .select()
      .from(userSubscriptions)
      .where(eq(userSubscriptions.userId, ctx.user.id))
      .limit(1);
    const subscription = subs[0] ?? null;
    if (!subscription || subscription.status !== "active") {
      return {
        success: false,
        message: "কোনো সক্রিয় সাবস্ক্রিপশন পাওয়া যায়নি / No active subscription found",
      };
    }
    await db
      .update(userSubscriptions)
      .set({ status: "cancelled", autoRenew: false })
      .where(eq(userSubscriptions.userId, ctx.user.id));
    return {
      success: true,
      message: "সাবস্ক্রিপশন বাতিল সফল / Subscription cancelled successfully",
    };
  }),

  /**
   * Get subscription features for a tier
   */
  getFeatures: protectedProcedure
    .input(z.object({ tierId: z.enum(["free", "pro", "premium"]) }))
    .query(({ input }) => {
      const tier = SUBSCRIPTION_TIERS[input.tierId];
      return {
        tier: tier.id,
        tierName: tier.name,
        features: tier.features,
      };
    }),

  /**
   * Compare subscription tiers (feature definitions)
   */
  compareTiers: protectedProcedure.query(() => {
    const tiers = Object.values(SUBSCRIPTION_TIERS);
    return {
      tiers: tiers.map((tier) => ({
        id: tier.id,
        name: tier.name,
        price: tier.price,
        features: tier.features,
      })),
    };
  }),

  /**
   * Get billing history from real transaction rows
   */
  getBillingHistory: protectedProcedure.query(async ({ ctx }) => {
    try {
      const db = await getDb();
      if (!db) return { history: [], total: 0, configured: false };
      const rows = await db
        .select()
        .from(sslcommerzTransactions)
        .where(eq(sslcommerzTransactions.userId, ctx.user.id))
        .orderBy(desc(sslcommerzTransactions.createdAt));
      const history = rows.map((row) => ({
        id: row.transactionId,
        plan: row.plan,
        amount: parseFloat(row.amount.toString()),
        currency: row.currency,
        status: row.status,
        date: row.completedAt ?? row.createdAt,
      }));
      const total = rows
        .filter((row) => row.status === "completed")
        .reduce((sum, row) => sum + parseFloat(row.amount.toString()), 0);
      return { history, total, configured: true };
    } catch (error) {
      console.error("Failed to get billing history:", error);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "বিলিং ইতিহাস পেতে ব্যর্থ / Failed to get billing history",
      });
    }
  }),

  /**
   * Get saved payment methods (masked; never full account numbers)
   */
  getPaymentMethods: protectedProcedure.query(async ({ ctx }) => {
    try {
      const db = await getDb();
      if (!db) return { methods: [], default: null, configured: false };
      const rows = await db
        .select()
        .from(paymentMethods)
        .where(eq(paymentMethods.userId, ctx.user.id));
      const methods = rows.map((row) => ({
        id: row.id,
        type: row.type,
        isDefault: row.isDefault,
        cardLastFour: row.cardLastFour,
        cardBrand: row.cardBrand,
        cardExpiry: row.cardExpiry,
        phoneNumber: row.phoneNumber,
        bankName: row.bankName,
      }));
      const defaultMethod = methods.find((m) => m.isDefault) ?? null;
      return { methods, default: defaultMethod, configured: true };
    } catch (error) {
      console.error("Failed to get payment methods:", error);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "পেমেন্ট পদ্ধতি পেতে ব্যর্থ / Failed to get payment methods",
      });
    }
  }),

  /**
   * Add a card payment method. `token` is a Stripe payment method id;
   * it is attached to the user's Stripe customer for real, or the call
   * fails with "Card payment is not configured yet".
   */
  addPaymentMethod: protectedProcedure
    .input(z.object({ token: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      try {
        const stripe = getStripeClient(); // throws when key is missing
        const db = await getDb();
        if (!db) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Payment service is not available right now",
          });
        }

        const customers = await db
          .select()
          .from(stripeCustomers)
          .where(eq(stripeCustomers.userId, ctx.user.id))
          .limit(1);
        let customerId = customers[0]?.stripeCustomerId ?? null;
        if (!customerId) {
          const customer = await stripe.customers.create({
            email: ctx.user.email || undefined,
            name: ctx.user.name || undefined,
            metadata: { userId: ctx.user.id.toString() },
          });
          customerId = customer.id;
          await db.insert(stripeCustomers).values({
            userId: ctx.user.id,
            stripeCustomerId: customerId,
            email: ctx.user.email || "",
          });
        }

        const attached = await stripe.paymentMethods.attach(input.token, {
          customer: customerId,
        });
        await stripe.customers.update(customerId, {
          invoice_settings: { default_payment_method: attached.id },
        });

        const card = attached.card;
        await db.insert(paymentMethods).values({
          userId: ctx.user.id,
          type: "card",
          isDefault: true,
          cardLastFour: card?.last4 ?? null,
          cardBrand: card?.brand ?? null,
          cardExpiry: card
            ? `${String(card.exp_month).padStart(2, "0")}/${String(card.exp_year).slice(-2)}`
            : null,
          stripePaymentMethodId: attached.id,
        });

        return {
          success: true,
          message: "পেমেন্ট পদ্ধতি যোগ সফল / Payment method added successfully",
          lastFour: card?.last4 ?? null,
        };
      } catch (error) {
        console.error("Failed to add payment method:", error);
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "পেমেন্ট পদ্ধতি যোগ ব্যর্থ / Failed to add payment method",
        });
      }
    }),
});
