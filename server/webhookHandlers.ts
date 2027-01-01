/**
 * Webhook Handlers for Payment Gateways
 * Handles payment confirmation callbacks from all gateways.
 *
 * SECURITY: these handlers trust the payload they are given. Callers MUST
 * verify the gateway signature / validation API before invoking them;
 * never wire them directly to an unauthenticated HTTP route.
 */

import { stripeTransactions, bkashTransactions, nagadTransactions, rocketTransactions, paymentHistory } from "../drizzle/schema.js";
import { eq } from "drizzle-orm";
import { getDb } from "./db.js";

interface StripeWebhookEvent {
  type: string;
  data: { object: { id: string } };
}

interface SSLCommerzWebhookData {
  status?: string;
  tran_id?: string;
  val_id?: string;
  currency?: string;
  amount?: string | number;
}

interface BKashWebhookData {
  statusCode?: string;
  statusMessage?: string;
  trxID?: string;
  amount?: string | number;
}

interface NagadWebhookData {
  status?: string;
  orderId?: string;
  amount?: string | number;
}

interface RocketWebhookData {
  status?: string;
  trxId?: string;
  amount?: string | number;
}

function amountMatches(expected: string, actual: string | number | undefined): boolean {
  if (actual === undefined) return true; // gateway did not send an amount
  return Math.abs(Number(expected) - Number(actual)) < 0.01;
}

/**
 * Handle Stripe webhook events
 */
export async function handleStripeWebhook(event: StripeWebhookEvent) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  try {
    switch (event.type) {
      case "payment_intent.succeeded":
        const paymentIntent = event.data.object;
        
        // Update Stripe transaction
        await db
          .update(stripeTransactions)
          .set({
            status: "succeeded",
            completedAt: new Date(),
          })
          .where(eq(stripeTransactions.stripePaymentIntentId, paymentIntent.id));

        // Update payment history
        const stripePayment = await db.query.stripeTransactions.findFirst({
          where: eq(stripeTransactions.stripePaymentIntentId, paymentIntent.id),
        });

        if (stripePayment) {
          await db
            .update(paymentHistory)
            .set({
              status: "completed",
              completedAt: new Date(),
            })
            .where(eq(paymentHistory.transactionId, paymentIntent.id));

          // Subscription activation will be handled in the payment verification flow
        }
        break;

      case "payment_intent.payment_failed":
        const failedIntent = event.data.object;
        
        await db
          .update(stripeTransactions)
          .set({
            status: "failed",
          })
          .where(eq(stripeTransactions.stripePaymentIntentId, failedIntent.id));

        await db
          .update(paymentHistory)
          .set({
            status: "failed",
          })
          .where(eq(paymentHistory.transactionId, failedIntent.id));
        break;
    }

    return { success: true };
  } catch (error) {
    console.error("Error handling Stripe webhook:", error);
    throw new Error("Webhook processing failed");
  }
}

/**
 * Handle SSLCommerz webhook events
 */
export async function handleSSLCommerzWebhook(data: SSLCommerzWebhookData) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  try {
    const { status, tran_id, amount } = data;
    if (!tran_id) return { success: false };

    if (status === "VALID") {
      // Payment verified
      const payment = await db.query.paymentHistory.findFirst({
        where: eq(paymentHistory.transactionId, tran_id),
      });

      if (payment && amountMatches(payment.amount, amount)) {
        await db
          .update(paymentHistory)
          .set({
            status: "completed",
            completedAt: new Date(),
          })
          .where(eq(paymentHistory.transactionId, tran_id));

        // Subscription activation will be handled in the payment verification flow
      } else if (payment) {
        console.error("SSLCommerz webhook amount mismatch; not marking completed");
        return { success: false };
      }
    } else if (status === "FAILED") {
      // Payment failed
      await db
        .update(paymentHistory)
        .set({
          status: "failed",
        })
        .where(eq(paymentHistory.transactionId, tran_id));
    }

    return { success: true };
  } catch (error) {
    console.error("Error handling SSLCommerz webhook:", error);
    throw new Error("Webhook processing failed");
  }
}

/**
 * Handle bKash webhook events
 */
export async function handleBKashWebhook(data: BKashWebhookData) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  try {
    const { statusCode, trxID, amount } = data;
    if (!trxID) return { success: false };

    if (statusCode === "0000") {
      // Payment successful
      const transaction = await db.query.bkashTransactions.findFirst({
        where: eq(bkashTransactions.bkashPaymentId, trxID),
      });

      if (transaction && amountMatches(transaction.amount, amount)) {
        await db
          .update(bkashTransactions)
          .set({
            status: "completed",
            completedAt: new Date(),
          })
          .where(eq(bkashTransactions.bkashPaymentId, trxID));

        // Update payment history
        await db
          .update(paymentHistory)
          .set({
            status: "completed",
            completedAt: new Date(),
          })
          .where(eq(paymentHistory.transactionId, trxID));

        // Subscription activation will be handled in the payment verification flow
      }
    } else {
      // Payment failed
      await db
        .update(bkashTransactions)
        .set({
          status: "failed",
        })
        .where(eq(bkashTransactions.bkashPaymentId, trxID));

      await db
        .update(paymentHistory)
        .set({
          status: "failed",
        })
        .where(eq(paymentHistory.transactionId, trxID));
    }

    return { success: true };
  } catch (error) {
    console.error("Error handling bKash webhook:", error);
    throw new Error("Webhook processing failed");
  }
}

/**
 * Handle Nagad webhook events
 */
export async function handleNagadWebhook(data: NagadWebhookData) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  try {
    const { status, orderId, amount } = data;
    if (!orderId) return { success: false };

    if (status === "success") {
      // Payment successful
      const transaction = await db.query.nagadTransactions.findFirst({
        where: eq(nagadTransactions.nagadPaymentId, orderId),
      });

      if (transaction && amountMatches(transaction.amount, amount)) {
        await db
          .update(nagadTransactions)
          .set({
            status: "completed",
            completedAt: new Date(),
          })
          .where(eq(nagadTransactions.nagadPaymentId, orderId));

        // Update payment history
        await db
          .update(paymentHistory)
          .set({
            status: "completed",
            completedAt: new Date(),
          })
          .where(eq(paymentHistory.transactionId, orderId));

        // Subscription activation will be handled in the payment verification flow
      }
    } else {
      // Payment failed
      await db
        .update(nagadTransactions)
        .set({
          status: "failed",
        })
        .where(eq(nagadTransactions.nagadPaymentId, orderId));

      await db
        .update(paymentHistory)
        .set({
          status: "failed",
        })
        .where(eq(paymentHistory.transactionId, orderId));
    }

    return { success: true };
  } catch (error) {
    console.error("Error handling Nagad webhook:", error);
    throw new Error("Webhook processing failed");
  }
}

/**
 * Handle Rocket webhook events
 */
export async function handleRocketWebhook(data: RocketWebhookData) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  try {
    const { status, trxId, amount } = data;
    if (!trxId) return { success: false };

    if (status === "completed") {
      // Payment successful
      const transaction = await db.query.rocketTransactions.findFirst({
        where: eq(rocketTransactions.rocketPaymentId, trxId),
      });

      if (transaction && amountMatches(transaction.amount, amount)) {
        await db
          .update(rocketTransactions)
          .set({
            status: "completed",
            completedAt: new Date(),
          })
          .where(eq(rocketTransactions.rocketPaymentId, trxId));

        // Update payment history
        await db
          .update(paymentHistory)
          .set({
            status: "completed",
            completedAt: new Date(),
          })
          .where(eq(paymentHistory.transactionId, trxId));

        // Subscription activation will be handled in the payment verification flow
      }
    } else {
      // Payment failed
      await db
        .update(rocketTransactions)
        .set({
          status: "failed",
        })
        .where(eq(rocketTransactions.rocketPaymentId, trxId));

      await db
        .update(paymentHistory)
        .set({
          status: "failed",
        })
        .where(eq(paymentHistory.transactionId, trxId));
    }

    return { success: true };
  } catch (error) {
    console.error("Error handling Rocket webhook:", error);
    throw new Error("Webhook processing failed");
  }
}
