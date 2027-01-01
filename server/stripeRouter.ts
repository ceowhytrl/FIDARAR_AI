import { router, publicProcedure, protectedProcedure } from "./_core/trpc.js";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import Stripe from "stripe";
import { getDb } from "./db.js";
import {
  stripeCustomers,
  stripeSubscriptions,
  stripeInvoices,
  stripePrices,
  stripeProducts,
} from "../drizzle/schema.js";
import { eq, and } from "drizzle-orm";

/**
 * Stripe Payment Router
 *
 * Stripe is initialised lazily: the server must boot with no
 * STRIPE_SECRET_KEY. Procedures that need Stripe then fail with a clear
 * "Card payment is not configured yet" error instead of crashing at
 * import time or faking success. Read-only procedures return empty
 * lists with a configured flag when the database is unavailable.
 */

export const STRIPE_NOT_CONFIGURED_MESSAGE =
  "Card payment is not configured yet";

export function isStripeConfigured(): boolean {
  return (process.env.STRIPE_SECRET_KEY || "").trim().length > 0;
}

export function getStripeClient(): Stripe {
  const key = (process.env.STRIPE_SECRET_KEY || "").trim();
  if (!key) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: STRIPE_NOT_CONFIGURED_MESSAGE,
    });
  }
  return new Stripe(key);
}

function toGenericError(error: unknown, fallback: string): TRPCError {
  if (error instanceof TRPCError) return error;
  return new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: fallback });
}

/**
 * Return the user's Stripe customer id, creating the customer (and the
 * local record) when needed. Never returns an empty/null id: callers can
 * use the result directly.
 */
async function getOrCreateStripeCustomerId(
  stripe: Stripe,
  user: { id: number; email?: string | null; name?: string | null }
): Promise<string> {
  const db = await getDb();
  if (!db) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Payment service is not available right now",
    });
  }

  const existing = await db
    .select()
    .from(stripeCustomers)
    .where(eq(stripeCustomers.userId, user.id))
    .limit(1);
  const existingCustomer = existing[0] ?? null;
  if (existingCustomer?.stripeCustomerId) {
    return existingCustomer.stripeCustomerId;
  }

  const customer = await stripe.customers.create({
    email: user.email || undefined,
    name: user.name || undefined,
    metadata: { userId: user.id.toString() },
  });
  if (!customer?.id) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to create card customer",
    });
  }

  await db.insert(stripeCustomers).values({
    userId: user.id,
    stripeCustomerId: customer.id,
    email: user.email || "",
  });

  return customer.id;
}

export const stripeRouter = router({
  /**
   * Create a Stripe customer for the user
   */
  createCustomer: protectedProcedure
    .input(
      z.object({
        email: z.string().email(),
        name: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const stripe = getStripeClient();
        const customerId = await getOrCreateStripeCustomerId(stripe, {
          id: ctx.user.id,
          email: input.email,
          name: input.name ?? ctx.user.name,
        });
        return { success: true, customerId };
      } catch (error) {
        console.error("Error creating Stripe customer:", error);
        throw toGenericError(error, "Failed to create card customer");
      }
    }),

  /**
   * Create a checkout session for payment
   */
  createCheckoutSession: protectedProcedure
    .input(
      z.object({
        priceId: z.string().min(1),
        successUrl: z.string().url(),
        cancelUrl: z.string().url(),
        quantity: z.number().int().positive().default(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const stripe = getStripeClient();
        const customerId = await getOrCreateStripeCustomerId(stripe, ctx.user);

        const session = await stripe.checkout.sessions.create({
          customer: customerId,
          line_items: [{ price: input.priceId, quantity: input.quantity }],
          mode: "payment",
          success_url: input.successUrl,
          cancel_url: input.cancelUrl,
          metadata: { userId: ctx.user.id.toString() },
        });

        if (!session.url) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to create checkout session",
          });
        }
        return { success: true, sessionId: session.id, url: session.url };
      } catch (error) {
        console.error("Error creating checkout session:", error);
        throw toGenericError(error, "Failed to create checkout session");
      }
    }),

  /**
   * Create a subscription checkout session
   */
  createSubscriptionCheckout: protectedProcedure
    .input(
      z.object({
        priceId: z.string().min(1),
        successUrl: z.string().url(),
        cancelUrl: z.string().url(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const stripe = getStripeClient();
        const customerId = await getOrCreateStripeCustomerId(stripe, ctx.user);

        const session = await stripe.checkout.sessions.create({
          customer: customerId,
          line_items: [{ price: input.priceId, quantity: 1 }],
          mode: "subscription",
          success_url: input.successUrl,
          cancel_url: input.cancelUrl,
          metadata: { userId: ctx.user.id.toString() },
        });

        if (!session.url) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to create subscription checkout",
          });
        }
        return { success: true, sessionId: session.id, url: session.url };
      } catch (error) {
        console.error("Error creating subscription checkout:", error);
        throw toGenericError(error, "Failed to create subscription checkout");
      }
    }),

  /**
   * Get user's payment history (real invoice rows; empty when none/DB down)
   */
  getPaymentHistory: protectedProcedure.query(async ({ ctx }) => {
    try {
      const db = await getDb();
      if (!db) {
        return { success: true, configured: false, invoices: [] };
      }
      const invoices = await db
        .select()
        .from(stripeInvoices)
        .where(eq(stripeInvoices.userId, ctx.user.id));

      return {
        success: true,
        configured: isStripeConfigured(),
        invoices: invoices.map((inv) => ({
          id: inv.id,
          amount: inv.amount / 100,
          currency: inv.currency,
          status: inv.status,
          pdfUrl: inv.pdfUrl,
          hostedInvoiceUrl: inv.hostedInvoiceUrl,
          createdAt: inv.createdAt,
        })),
      };
    } catch (error) {
      console.error("Error fetching payment history:", error);
      throw toGenericError(error, "Failed to fetch payment history");
    }
  }),

  /**
   * Get user's subscriptions (real rows; empty when none/DB down)
   */
  getSubscriptions: protectedProcedure.query(async ({ ctx }) => {
    try {
      const db = await getDb();
      if (!db) {
        return { success: true, configured: false, subscriptions: [] };
      }
      const subscriptions = await db
        .select()
        .from(stripeSubscriptions)
        .where(eq(stripeSubscriptions.userId, ctx.user.id));

      return {
        success: true,
        configured: isStripeConfigured(),
        subscriptions: subscriptions.map((sub) => ({
          id: sub.id,
          stripeSubscriptionId: sub.stripeSubscriptionId,
          stripePriceId: sub.stripePriceId,
          status: sub.status,
          currentPeriodStart: sub.currentPeriodStart,
          currentPeriodEnd: sub.currentPeriodEnd,
          cancelledAt: sub.cancelledAt,
        })),
      };
    } catch (error) {
      console.error("Error fetching subscriptions:", error);
      throw toGenericError(error, "Failed to fetch subscriptions");
    }
  }),

  /**
   * Cancel a subscription at period end (real Stripe call + DB update)
   */
  cancelSubscription: protectedProcedure
    .input(z.object({ subscriptionId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      try {
        const stripe = getStripeClient();
        const db = await getDb();
        if (!db) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Payment service is not available right now",
          });
        }

        const rows = await db
          .select()
          .from(stripeSubscriptions)
          .where(
            and(
              eq(stripeSubscriptions.userId, ctx.user.id),
              eq(stripeSubscriptions.stripeSubscriptionId, input.subscriptionId)
            )
          )
          .limit(1);
        const subscription = rows[0] ?? null;
        if (!subscription) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Subscription not found",
          });
        }

        const cancelled = await stripe.subscriptions.update(
          input.subscriptionId,
          { cancel_at_period_end: true }
        );

        await db
          .update(stripeSubscriptions)
          .set({
            status: cancelled.status as typeof subscription.status,
            cancelledAt: new Date(),
          })
          .where(eq(stripeSubscriptions.id, subscription.id));

        return { success: true, cancelAtPeriodEnd: true };
      } catch (error) {
        console.error("Error cancelling subscription:", error);
        throw toGenericError(error, "Failed to cancel subscription");
      }
    }),

  /**
   * Get available products and prices (database rows only; empty list +
   * configured flag instead of a raw error when unavailable)
   */
  getProducts: publicProcedure.query(async () => {
    try {
      const db = await getDb();
      if (!db) {
        return { success: true, configured: false, products: [], prices: [] };
      }

      const products = await db
        .select()
        .from(stripeProducts)
        .where(eq(stripeProducts.isActive, true));
      const prices = await db
        .select()
        .from(stripePrices)
        .where(eq(stripePrices.isActive, true));

      return {
        success: true,
        configured: isStripeConfigured() && products.length > 0,
        products: products.map((p) => ({
          id: p.id,
          stripeProductId: p.stripeProductId,
          name: p.name,
          description: p.description,
          type: p.type,
        })),
        prices: prices.map((p) => ({
          id: p.id,
          stripePriceId: p.stripePriceId,
          stripeProductId: p.stripeProductId,
          amount: p.amount / 100,
          currency: p.currency,
          billingCycle: p.billingCycle,
        })),
      };
    } catch (error) {
      console.error("Error fetching products:", error);
      return { success: true, configured: false, products: [], prices: [] };
    }
  }),

  /**
   * Retrieve a checkout session belonging to the signed-in user
   */
  getCheckoutSession: protectedProcedure
    .input(z.object({ sessionId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      try {
        const stripe = getStripeClient();
        const session = await stripe.checkout.sessions.retrieve(
          input.sessionId
        );

        if (session.metadata?.userId !== ctx.user.id.toString()) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Checkout session not found",
          });
        }

        return {
          success: true,
          session: {
            id: session.id,
            status: session.payment_status,
            amount: session.amount_total ? session.amount_total / 100 : 0,
            currency: session.currency,
            customerEmail: session.customer_email,
          },
        };
      } catch (error) {
        console.error("Error retrieving checkout session:", error);
        throw toGenericError(error, "Failed to retrieve checkout session");
      }
    }),
});
