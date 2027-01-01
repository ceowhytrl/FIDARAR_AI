/**
 * Stripe payment router (plan-based checkout).
 *
 * Previously this file was entirely mock: fake checkout URLs, fake
 * payment history and a fake active "pro" subscription. Now every
 * procedure either talks to real Stripe / the real database, or fails
 * with a clear "Card payment is not configured yet" error. No invented
 * prices: pricing comes from the subscriptionPlans table, and checkout
 * needs real Stripe price ids from the environment:
 *   STRIPE_SECRET_KEY
 *   STRIPE_PRICE_PRO_MONTHLY / STRIPE_PRICE_PRO_YEARLY
 *   STRIPE_PRICE_PREMIUM_MONTHLY / STRIPE_PRICE_PREMIUM_YEARLY
 *   APP_URL (or FRONTEND_URL / BACKEND_URL) for return URLs
 */

import { router, protectedProcedure } from "./_core/trpc.js";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "./db.js";
import {
  stripeCustomers,
  stripeInvoices,
  stripeSubscriptions,
  subscriptionPlans,
} from "../drizzle/schema.js";
import {
  getStripeClient,
  isStripeConfigured,
  STRIPE_NOT_CONFIGURED_MESSAGE,
} from "./stripeRouter.js";

function appBaseUrl(): string {
  const raw =
    process.env.APP_URL ||
    process.env.FRONTEND_URL ||
    process.env.BACKEND_URL ||
    "";
  return raw.replace(/\/+$/, "");
}

function priceIdFor(
  planId: "pro" | "premium",
  billingCycle: "monthly" | "annual"
): string {
  const key = `STRIPE_PRICE_${planId.toUpperCase()}_${
    billingCycle === "annual" ? "YEARLY" : "MONTHLY"
  }`;
  return (process.env[key] || "").trim();
}

function notConfigured(): TRPCError {
  return new TRPCError({
    code: "PRECONDITION_FAILED",
    message: STRIPE_NOT_CONFIGURED_MESSAGE,
  });
}

function generic(error: unknown, fallback: string): TRPCError {
  if (error instanceof TRPCError) return error;
  return new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: fallback });
}

export const stripePaymentRouter = router({
  // Create a real Stripe checkout session for a subscription upgrade
  createCheckoutSession: protectedProcedure
    .input(
      z.object({
        planId: z.enum(["pro", "premium"]),
        billingCycle: z.enum(["monthly", "annual"]),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const stripe = getStripeClient(); // throws when key is missing
        const priceId = priceIdFor(input.planId, input.billingCycle);
        const base = appBaseUrl();
        if (!priceId || !base) throw notConfigured();

        const session = await stripe.checkout.sessions.create({
          mode: "subscription",
          line_items: [{ price: priceId, quantity: 1 }],
          customer_email: ctx.user.email || undefined,
          success_url: `${base}/payment/success`,
          cancel_url: `${base}/payment/cancelled`,
          metadata: {
            userId: ctx.user.id.toString(),
            planId: input.planId,
            billingCycle: input.billingCycle,
          },
        });

        if (!session.url) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to create checkout session",
          });
        }
        return {
          sessionId: session.id,
          checkoutUrl: session.url,
          planId: input.planId,
          billingCycle: input.billingCycle,
        };
      } catch (error) {
        console.error("Error creating Stripe checkout session:", error);
        throw generic(error, "Failed to create checkout session");
      }
    }),

  // Real payment history from stored Stripe invoices
  getPaymentHistory: protectedProcedure.query(async ({ ctx }) => {
    try {
      const db = await getDb();
      if (!db) {
        return {
          payments: [],
          totalSpent: 0,
          nextBillingDate: null as Date | null,
          configured: false,
        };
      }
      const invoices = await db
        .select()
        .from(stripeInvoices)
        .where(eq(stripeInvoices.userId, ctx.user.id))
        .orderBy(desc(stripeInvoices.createdAt));

      const payments = invoices.map((inv) => ({
        id: inv.stripeInvoiceId,
        amount: inv.amount / 100,
        currency: inv.currency.toUpperCase(),
        status: inv.status,
        date: inv.createdAt,
        planId: null as string | null,
        invoiceUrl: inv.hostedInvoiceUrl,
      }));
      const totalSpent = invoices
        .filter((inv) => inv.status === "paid")
        .reduce((sum, inv) => sum + inv.amount / 100, 0);

      const subs = await db
        .select()
        .from(stripeSubscriptions)
        .where(eq(stripeSubscriptions.userId, ctx.user.id))
        .orderBy(desc(stripeSubscriptions.createdAt))
        .limit(1);

      return {
        payments,
        totalSpent,
        nextBillingDate: subs[0]?.currentPeriodEnd ?? null,
        configured: isStripeConfigured(),
      };
    } catch (error) {
      console.error("Error fetching Stripe payment history:", error);
      throw generic(error, "Failed to fetch payment history");
    }
  }),

  // Real current card subscription, or an honest "none"
  getSubscription: protectedProcedure.query(async ({ ctx }) => {
    try {
      const db = await getDb();
      if (!db) {
        return {
          status: "none",
          planId: null as string | null,
          billingCycle: null as string | null,
          amount: null as number | null,
          currency: null as string | null,
          startDate: null as Date | null,
          renewalDate: null as Date | null,
          configured: false,
        };
      }
      const subs = await db
        .select()
        .from(stripeSubscriptions)
        .where(eq(stripeSubscriptions.userId, ctx.user.id))
        .orderBy(desc(stripeSubscriptions.createdAt))
        .limit(1);
      const sub = subs[0] ?? null;
      if (!sub) {
        return {
          status: "none",
          planId: null as string | null,
          billingCycle: null as string | null,
          amount: null as number | null,
          currency: null as string | null,
          startDate: null as Date | null,
          renewalDate: null as Date | null,
          configured: isStripeConfigured(),
        };
      }
      return {
        status: sub.status,
        planId: null as string | null,
        billingCycle: null as string | null,
        amount: null as number | null,
        currency: null as string | null,
        startDate: sub.currentPeriodStart,
        renewalDate: sub.currentPeriodEnd,
        configured: isStripeConfigured(),
      };
    } catch (error) {
      console.error("Error fetching Stripe subscription:", error);
      throw generic(error, "Failed to fetch subscription");
    }
  }),

  // Cancel the user's real Stripe subscription at period end
  cancelSubscription: protectedProcedure
    .input(z.object({ reason: z.string().optional() }))
    .mutation(async ({ ctx }) => {
      try {
        const stripe = getStripeClient();
        const db = await getDb();
        if (!db) throw notConfigured();

        const subs = await db
          .select()
          .from(stripeSubscriptions)
          .where(eq(stripeSubscriptions.userId, ctx.user.id))
          .orderBy(desc(stripeSubscriptions.createdAt))
          .limit(1);
        const sub = subs[0] ?? null;
        if (!sub || sub.status === "canceled") {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "No active card subscription found",
          });
        }

        const cancelled = await stripe.subscriptions.update(
          sub.stripeSubscriptionId,
          { cancel_at_period_end: true }
        );
        await db
          .update(stripeSubscriptions)
          .set({
            status: cancelled.status as typeof sub.status,
            cancelledAt: new Date(),
          })
          .where(eq(stripeSubscriptions.id, sub.id));

        return {
          success: true,
          message:
            "সাবস্ক্রিপশন বাতিল করা হয়েছে / Subscription will cancel at the end of the current period",
          cancelledAt: new Date(),
          cancelAtPeriodEnd: true,
          refundAmount: 0,
          refundStatus: "none",
        };
      } catch (error) {
        console.error("Error cancelling Stripe subscription:", error);
        throw generic(error, "Failed to cancel subscription");
      }
    }),

  // Attach a real payment method to the user's Stripe customer
  updatePaymentMethod: protectedProcedure
    .input(z.object({ paymentMethodId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      try {
        const stripe = getStripeClient();
        const db = await getDb();
        if (!db) throw notConfigured();

        const customers = await db
          .select()
          .from(stripeCustomers)
          .where(eq(stripeCustomers.userId, ctx.user.id))
          .limit(1);
        const customer = customers[0] ?? null;
        if (!customer?.stripeCustomerId) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "No card customer found for this account yet",
          });
        }

        const attached = await stripe.paymentMethods.attach(
          input.paymentMethodId,
          { customer: customer.stripeCustomerId }
        );
        await stripe.customers.update(customer.stripeCustomerId, {
          invoice_settings: { default_payment_method: attached.id },
        });

        const card = attached.card;
        return {
          success: true,
          message: "পেমেন্ট পদ্ধতি আপডেট করা হয়েছে / Payment method updated",
          lastFour: card?.last4 ?? null,
          expiryDate: card
            ? `${String(card.exp_month).padStart(2, "0")}/${String(card.exp_year).slice(-2)}`
            : null,
        };
      } catch (error) {
        console.error("Error updating payment method:", error);
        throw generic(error, "Failed to update payment method");
      }
    }),

  // Real invoice details from the database (own invoices only)
  getInvoice: protectedProcedure
    .input(z.object({ invoiceId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      try {
        const db = await getDb();
        if (!db) throw notConfigured();
        const rows = await db
          .select()
          .from(stripeInvoices)
          .where(
            and(
              eq(stripeInvoices.userId, ctx.user.id),
              eq(stripeInvoices.stripeInvoiceId, input.invoiceId)
            )
          )
          .limit(1);
        const inv = rows[0] ?? null;
        if (!inv) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Invoice not found" });
        }
        return {
          id: inv.stripeInvoiceId,
          amount: inv.amount / 100,
          currency: inv.currency.toUpperCase(),
          status: inv.status,
          date: inv.createdAt,
          planId: null as string | null,
          billingCycle: null as string | null,
          items: [] as { description: string; amount: number; quantity: number }[],
          subtotal: inv.amount / 100,
          tax: null as number | null,
          total: inv.amount / 100,
          pdfUrl: inv.pdfUrl,
        };
      } catch (error) {
        console.error("Error fetching invoice:", error);
        throw generic(error, "Failed to fetch invoice");
      }
    }),

  // Real invoice PDF link when Stripe provided one
  downloadInvoice: protectedProcedure
    .input(z.object({ invoiceId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      try {
        const db = await getDb();
        if (!db) throw notConfigured();
        const rows = await db
          .select()
          .from(stripeInvoices)
          .where(
            and(
              eq(stripeInvoices.userId, ctx.user.id),
              eq(stripeInvoices.stripeInvoiceId, input.invoiceId)
            )
          )
          .limit(1);
        const inv = rows[0] ?? null;
        if (!inv) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Invoice not found" });
        }
        if (!inv.pdfUrl) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Invoice PDF is not available for this invoice",
          });
        }
        return {
          success: true,
          downloadUrl: inv.pdfUrl,
          filename: `invoice-${inv.stripeInvoiceId}.pdf`,
        };
      } catch (error) {
        console.error("Error downloading invoice:", error);
        throw generic(error, "Failed to download invoice");
      }
    }),

  // Pricing plans from the database only; empty + configured=false when
  // no plans are seeded yet. No prices are invented in code.
  getPricingPlans: protectedProcedure.query(async () => {
    try {
      const db = await getDb();
      if (!db) return { plans: [], configured: false };
      const plans = await db
        .select()
        .from(subscriptionPlans)
        .where(eq(subscriptionPlans.isActive, true));
      return {
        configured: plans.length > 0,
        plans: plans.map((plan) => ({
          id: plan.slug,
          name: plan.name,
          description: plan.description,
          price: parseFloat(plan.price.toString()),
          currency: plan.currency,
          billingCycle: plan.billingCycle,
          features: plan.features ?? [],
        })),
      };
    } catch (error) {
      console.error("Error fetching pricing plans:", error);
      return { plans: [], configured: false };
    }
  }),
});
