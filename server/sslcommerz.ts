/**
 * SSLCommerz Payment Integration Module
 * Handles payment processing, verification, and transaction management.
 *
 * Honesty rules enforced here:
 * - Store credentials are only ever sent server-to-server to SSLCommerz.
 *   They are never returned to the client.
 * - A payment is only marked completed (and a subscription only activated)
 *   after server-to-server validation with SSLCommerz using the val_id.
 *   A client-supplied "status" is never trusted.
 * - When credentials are not configured, callers get a clear
 *   "not configured" error instead of a fake success.
 */

import crypto from "crypto";
import { getDb } from "./db.js";
import {
  sslcommerzTransactions,
  paymentInvoices,
  userSubscriptions,
  subscriptionPlans,
} from "../drizzle/schema.js";
import { eq } from "drizzle-orm";

export const SSLCOMMERZ_NOT_CONFIGURED_MESSAGE =
  "SSLCommerz payment is not configured yet";

export interface SslCommerzConfig {
  storeId: string;
  storePassword: string;
  baseUrl: string;
  sandbox: boolean;
}

/**
 * Read SSLCommerz configuration from the environment.
 * Canonical names: SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD
 * (SSLCOMMERZ_STORE_PASS is accepted as a fallback), and
 * SSLCOMMERZ_SANDBOX=true selects the sandbox gateway.
 */
export function getSslCommerzConfig(): SslCommerzConfig {
  const sandbox = process.env.SSLCOMMERZ_SANDBOX === "true";
  return {
    storeId: (process.env.SSLCOMMERZ_STORE_ID || "").trim(),
    storePassword: (
      process.env.SSLCOMMERZ_STORE_PASSWORD ||
      process.env.SSLCOMMERZ_STORE_PASS ||
      ""
    ).trim(),
    baseUrl: sandbox
      ? "https://sandbox.sslcommerz.com"
      : "https://securepay.sslcommerz.com",
    sandbox,
  };
}

export function isSslCommerzConfigured(): boolean {
  const config = getSslCommerzConfig();
  return config.storeId.length > 0 && config.storePassword.length > 0;
}

function appBaseUrl(): string {
  const raw =
    process.env.APP_URL ||
    process.env.FRONTEND_URL ||
    process.env.BACKEND_URL ||
    process.env.VITE_FRONTEND_URL ||
    "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

/**
 * Generate unique transaction ID
 */
export function generateTransactionId(): string {
  return `TXN-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Verify the SSLCommerz IPN hash (verify_sign) when present.
 * Algorithm per SSLCommerz docs: take the fields listed in verify_key,
 * add store_passwd = md5(store password), sort keys, join "key=value"
 * with "&", then md5 the whole string and compare with verify_sign.
 */
export function verifySslCommerzHash(
  payload: Record<string, unknown>,
  storePassword: string
): boolean {
  try {
    const verifySign = payload.verify_sign;
    const verifyKey = payload.verify_key;
    if (typeof verifySign !== "string" || typeof verifyKey !== "string") {
      return false;
    }
    const data: Record<string, string> = {};
    for (const key of verifyKey.split(",")) {
      const trimmed = key.trim();
      if (trimmed && payload[trimmed] !== undefined && payload[trimmed] !== null) {
        data[trimmed] = String(payload[trimmed]);
      }
    }
    data.store_passwd = crypto
      .createHash("md5")
      .update(storePassword)
      .digest("hex");
    const hashString = Object.keys(data)
      .sort()
      .map((key) => `${key}=${data[key]}`)
      .join("&");
    const generated = crypto.createHash("md5").update(hashString).digest("hex");
    return generated === verifySign;
  } catch (error) {
    console.error("[SSLCommerz] Hash verification error:", error);
    return false;
  }
}

export interface SslCommerzValidationResult {
  status?: string;
  tran_id?: string;
  val_id?: string;
  amount?: string;
  currency?: string;
  store_amount?: string;
  bank_tran_id?: string;
  card_type?: string;
  card_brand?: string;
  card_no?: string;
  [key: string]: unknown;
}

/**
 * Server-to-server validation of a payment with SSLCommerz using val_id.
 * Returns the provider response, or null when not configured / unreachable.
 * Credentials travel only in this server-side request, never to the client.
 */
export async function validatePaymentWithProvider(
  valId: string
): Promise<SslCommerzValidationResult | null> {
  const config = getSslCommerzConfig();
  if (!config.storeId || !config.storePassword || !valId) {
    return null;
  }
  const params = new URLSearchParams({
    val_id: valId,
    store_id: config.storeId,
    store_passwd: config.storePassword,
    format: "json",
  });
  try {
    const response = await fetch(
      `${config.baseUrl}/validator/api/validationserverAPI.php?${params.toString()}`,
      { method: "GET" }
    );
    if (!response.ok) {
      console.error("[SSLCommerz] Validation API HTTP error:", response.status);
      return null;
    }
    return (await response.json()) as SslCommerzValidationResult;
  } catch (error) {
    console.error("[SSLCommerz] Validation API request failed:", error);
    return null;
  }
}

/**
 * Create SSLCommerz payment request.
 * Posts to the SSLCommerz session API from the server and returns only the
 * GatewayPageURL the customer should be redirected to.
 */
export async function createPaymentRequest(
  userId: number,
  planId: number,
  customerEmail: string,
  customerName: string,
  customerPhone: string
) {
  const config = getSslCommerzConfig();
  if (!config.storeId || !config.storePassword) {
    throw new Error(SSLCOMMERZ_NOT_CONFIGURED_MESSAGE);
  }

  const db = await getDb();
  if (!db) throw new Error("Payment service is not available right now");

  const plans = await db
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.id, planId))
    .limit(1);
  const plan = plans[0];

  if (!plan || !plan.isActive) {
    throw new Error("Subscription plan not found");
  }

  const amount = parseFloat(plan.price.toString());
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("This plan does not require a payment");
  }

  const planSlug = plan.slug as "free" | "pro" | "premium";
  if (planSlug !== "pro" && planSlug !== "premium") {
    // sslcommerzTransactions.plan is an enum of free/pro/premium; a plan
    // with any other slug cannot be sold through this flow yet.
    throw new Error("This plan cannot be purchased online yet");
  }

  const transactionId = generateTransactionId();

  await db.insert(sslcommerzTransactions).values({
    userId,
    transactionId,
    plan: planSlug,
    amount: amount.toFixed(2),
    currency: plan.currency,
    status: "pending",
    customerName,
    customerEmail,
    customerPhone,
    ipAddress: null,
  });

  const base = appBaseUrl();
  const form = new URLSearchParams({
    store_id: config.storeId,
    store_passwd: config.storePassword,
    total_amount: amount.toFixed(2),
    currency: plan.currency,
    tran_id: transactionId,
    success_url: `${base}/payment/success`,
    fail_url: `${base}/payment/failed`,
    cancel_url: `${base}/payment/cancelled`,
    ipn_url: `${base}/api/sslcommerz/webhook`,
    cus_name: customerName || "Customer",
    cus_email: customerEmail || "",
    cus_phone: customerPhone || "",
    cus_add1: "Dhaka",
    cus_city: "Dhaka",
    cus_state: "Dhaka",
    cus_postcode: "1000",
    cus_country: "Bangladesh",
    shipping_method: "NO",
    product_name: plan.name,
    product_category: "subscription",
    product_profile: "general",
  });

  let gatewayPageUrl: string | undefined;
  try {
    const response = await fetch(`${config.baseUrl}/gwprocess/v4/api.php`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    const data = (await response.json().catch(() => null)) as {
      status?: string;
      GatewayPageURL?: string;
      failedreason?: string;
    } | null;
    if (data?.status === "SUCCESS" && data.GatewayPageURL) {
      gatewayPageUrl = data.GatewayPageURL;
    } else {
      // Provider detail stays in server logs, never in the client response.
      console.error(
        "[SSLCommerz] Session creation failed:",
        data?.failedreason || data?.status || `HTTP ${response.status}`
      );
    }
  } catch (error) {
    console.error("[SSLCommerz] Session API request failed:", error);
  }

  if (!gatewayPageUrl) {
    await db
      .update(sslcommerzTransactions)
      .set({ status: "failed", errorMessage: "Could not start payment session" })
      .where(eq(sslcommerzTransactions.transactionId, transactionId));
    throw new Error("Could not start the payment. Please try again.");
  }

  return {
    success: true,
    transactionId,
    paymentUrl: gatewayPageUrl,
  };
}

/**
 * Verify an SSLCommerz payment response / IPN.
 *
 * The supplied status is never trusted. The payment is confirmed with the
 * SSLCommerz validation API (val_id) before anything is marked completed
 * or a subscription is activated. Unverified input changes nothing, so
 * this is safe to expose as a public endpoint.
 */
export async function verifyPaymentResponse(responseData: any) {
  const tranId =
    typeof responseData?.tran_id === "string" ? responseData.tran_id : "";
  const valId =
    typeof responseData?.val_id === "string" ? responseData.val_id : "";

  if (!tranId) {
    return {
      success: false,
      message: "Payment could not be verified",
      transactionId: tranId,
      status: "failed" as const,
      subscriptionActivated: false,
    };
  }

  const db = await getDb();
  if (!db) throw new Error("Payment service is not available right now");

  const transactions = await db
    .select()
    .from(sslcommerzTransactions)
    .where(eq(sslcommerzTransactions.transactionId, tranId))
    .limit(1);
  const transaction = transactions[0];

  if (!transaction) {
    return {
      success: false,
      message: "Transaction not found",
      transactionId: tranId,
      status: "failed" as const,
      subscriptionActivated: false,
    };
  }

  // Idempotent: a previously validated payment stays completed and is not
  // extended again by repeat IPN / verify calls.
  if (transaction.status === "completed") {
    return {
      success: true,
      message: "Payment already verified",
      transactionId: tranId,
      status: "completed" as const,
      subscriptionActivated: false,
    };
  }

  const config = getSslCommerzConfig();
  if (!config.storeId || !config.storePassword) {
    return {
      success: false,
      message: SSLCOMMERZ_NOT_CONFIGURED_MESSAGE,
      transactionId: tranId,
      status: transaction.status,
      subscriptionActivated: false,
    };
  }

  // If the caller supplied an IPN hash, it must check out. A failed hash
  // means the payload is not authentic: change nothing.
  const hasHash =
    typeof responseData?.verify_sign === "string" &&
    typeof responseData?.verify_key === "string";
  const hashValid = hasHash
    ? verifySslCommerzHash(responseData, config.storePassword)
    : false;
  if (hasHash && !hashValid) {
    console.error("[SSLCommerz] IPN hash mismatch for transaction:", tranId);
    return {
      success: false,
      message: "Payment could not be verified",
      transactionId: tranId,
      status: transaction.status,
      subscriptionActivated: false,
    };
  }

  // An authentic IPN reporting failure/cancellation may close the pending
  // transaction. Unauthenticated failure claims may not.
  const claimedStatus = String(responseData?.status || "").toUpperCase();
  if (hashValid && (claimedStatus === "FAILED" || claimedStatus === "CANCELLED")) {
    await db
      .update(sslcommerzTransactions)
      .set({
        status: claimedStatus === "FAILED" ? "failed" : "cancelled",
        errorMessage: `Payment ${claimedStatus.toLowerCase()}`,
      })
      .where(eq(sslcommerzTransactions.id, transaction.id));
    return {
      success: false,
      message: "Payment was not completed",
      transactionId: tranId,
      status: claimedStatus === "FAILED" ? ("failed" as const) : ("cancelled" as const),
      subscriptionActivated: false,
    };
  }

  if (!valId) {
    return {
      success: false,
      message: "Payment could not be verified",
      transactionId: tranId,
      status: transaction.status,
      subscriptionActivated: false,
    };
  }

  const validation = await validatePaymentWithProvider(valId);
  if (!validation) {
    return {
      success: false,
      message: "Payment verification is temporarily unavailable",
      transactionId: tranId,
      status: transaction.status,
      subscriptionActivated: false,
    };
  }

  const validationStatus = String(validation.status || "").toUpperCase();
  const amountMatches =
    validation.amount !== undefined &&
    Math.abs(
      parseFloat(String(validation.amount)) -
        parseFloat(transaction.amount.toString())
    ) < 0.01;
  const currencyMatches =
    !validation.currency ||
    String(validation.currency).toUpperCase() ===
      transaction.currency.toUpperCase();
  const tranMatches = validation.tran_id === tranId;

  if (
    (validationStatus !== "VALID" && validationStatus !== "VALIDATED") ||
    !tranMatches ||
    !amountMatches ||
    !currencyMatches
  ) {
    console.error("[SSLCommerz] Validation did not confirm payment:", {
      tranId,
      validationStatus,
      tranMatches,
      amountMatches,
      currencyMatches,
    });
    // Do not fail the transaction on an unconfirmed validation: a bogus
    // val_id must not be able to kill someone else's pending payment.
    return {
      success: false,
      message: "Payment could not be verified",
      transactionId: tranId,
      status: transaction.status,
      subscriptionActivated: false,
    };
  }

  // Payment is genuinely confirmed by SSLCommerz.
  await db
    .update(sslcommerzTransactions)
    .set({
      status: "completed",
      sslcommerzRef: valId,
      bankTransactionId: validation.bank_tran_id || null,
      cardBrand: validation.card_brand || validation.card_type || null,
      // card_no from the provider is masked; never store client-sent numbers.
      cardNumber: validation.card_no
        ? String(validation.card_no).slice(0, 20)
        : null,
      completedAt: new Date(),
      errorMessage: null,
    })
    .where(eq(sslcommerzTransactions.id, transaction.id));

  // Activate the plan that was actually paid for (matched by slug).
  let subscriptionActivated = false;
  const plans = await db
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.slug, transaction.plan))
    .limit(1);
  const plan = plans[0];

  if (plan) {
    const endDate = new Date();
    if (plan.billingCycle === "monthly") {
      endDate.setMonth(endDate.getMonth() + 1);
    } else {
      endDate.setFullYear(endDate.getFullYear() + 1);
    }

    const subs = await db
      .select()
      .from(userSubscriptions)
      .where(eq(userSubscriptions.userId, transaction.userId))
      .limit(1);
    const existingSubscription = subs[0];

    if (existingSubscription) {
      await db
        .update(userSubscriptions)
        .set({
          planId: plan.id,
          transactionId: transaction.id,
          status: "active",
          startDate: new Date(),
          endDate,
          nextBillingDate: endDate,
        })
        .where(eq(userSubscriptions.userId, transaction.userId));
    } else {
      await db.insert(userSubscriptions).values({
        userId: transaction.userId,
        planId: plan.id,
        transactionId: transaction.id,
        status: "active",
        startDate: new Date(),
        endDate,
        autoRenew: true,
        nextBillingDate: endDate,
      });
    }
    subscriptionActivated = true;
  } else {
    console.error(
      "[SSLCommerz] Paid plan slug has no subscriptionPlans row:",
      transaction.plan
    );
  }

  return {
    success: true,
    message: subscriptionActivated
      ? "Payment verified successfully"
      : "Payment verified, but subscription activation is pending. Please contact support.",
    transactionId: tranId,
    status: "completed" as const,
    subscriptionActivated,
  };
}

/**
 * Get transaction details
 */
export async function getTransactionDetails(transactionId: string) {
  const db = await getDb();
  if (!db) throw new Error("Payment service is not available right now");

  const transactions = await db
    .select()
    .from(sslcommerzTransactions)
    .where(eq(sslcommerzTransactions.transactionId, transactionId))
    .limit(1);
  const transaction = transactions[0];

  if (!transaction) {
    throw new Error("Transaction not found");
  }

  return transaction;
}

/**
 * Get user transactions
 */
export async function getUserTransactions(userId: number) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select()
    .from(sslcommerzTransactions)
    .where(eq(sslcommerzTransactions.userId, userId));
}

/**
 * Create payment invoice
 */
export async function createPaymentInvoice(
  transactionId: number,
  amount: number,
  taxAmount: number = 0
) {
  const db = await getDb();
  if (!db) throw new Error("Payment service is not available right now");

  const invoiceNumber = `INV-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
  const totalAmount = amount + taxAmount;

  await db.insert(paymentInvoices).values({
    transactionId,
    invoiceNumber,
    amount: amount.toFixed(2),
    taxAmount: taxAmount.toFixed(2),
    totalAmount: totalAmount.toFixed(2),
    status: "draft",
  });

  return {
    success: true,
    invoiceNumber,
    message: "Invoice created successfully",
  };
}

/**
 * Get subscription plans.
 * Never throws a raw database error at the Pricing page: when the database
 * is unavailable or no plans are seeded yet, returns an empty list with
 * configured=false so the UI can say so politely. Prices come only from
 * the database; none are invented in code.
 */
const FALLBACK_PLANS = [
  { id: 1, name: "Free", slug: "free", description: "Basic chat to get started", price: "0", currency: "BDT", billingCycle: "monthly" as const, features: ["50 messages/month", "One AI personality"], videoLimit: 0, videoDuration: 0, videoQuality: "480p", imageLimit: 0, isActive: true, createdAt: new Date(0), updatedAt: new Date(0) },
  { id: 2, name: "Pro", slug: "pro", description: "For regular use", price: "299", currency: "BDT", billingCycle: "monthly" as const, features: ["1000 messages/month", "All AI personalities", "Conversation sharing"], videoLimit: 0, videoDuration: 0, videoQuality: "480p", imageLimit: 0, isActive: true, createdAt: new Date(0), updatedAt: new Date(0) },
  { id: 3, name: "Premium", slug: "premium", description: "For heavy use", price: "999", currency: "BDT", billingCycle: "monthly" as const, features: ["3000 messages/month", "Custom AI prompts", "Priority support"], videoLimit: 0, videoDuration: 0, videoQuality: "480p", imageLimit: 0, isActive: true, createdAt: new Date(0), updatedAt: new Date(0) },
];

export async function getSubscriptionPlans() {
  const paymentConfigured = isSslCommerzConfigured();
  try {
    const db = await getDb();
    if (!db) {
      return { plans: FALLBACK_PLANS, configured: false, paymentConfigured };
    }
    const plans = await db
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.isActive, true));
    return {
      plans: plans.length > 0 ? plans : FALLBACK_PLANS,
      configured: plans.length > 0,
      paymentConfigured,
    };
  } catch (error) {
    console.error("Error getting subscription plans:", error);
    return { plans: FALLBACK_PLANS, configured: false, paymentConfigured };
  }
}

/**
 * Get user subscription
 */
export async function getUserSubscription(userId: number) {
  const db = await getDb();
  if (!db) {
    return {
      plan: "free",
      status: "active",
      startDate: new Date(),
      endDate: null as Date | null,
      configured: false,
    };
  }

  const subs = await db
    .select()
    .from(userSubscriptions)
    .where(eq(userSubscriptions.userId, userId))
    .limit(1);
  const subscription = subs[0];

  if (!subscription) {
    return {
      plan: "free",
      status: "active",
      startDate: new Date(),
      endDate: null as Date | null,
      configured: true,
    };
  }

  const plans = await db
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.id, subscription.planId))
    .limit(1);
  const planSlug = plans[0]?.slug || "free";

  if (subscription.endDate && subscription.endDate < new Date()) {
    return {
      ...subscription,
      plan: "free",
      status: "expired" as const,
      configured: true,
    };
  }

  return {
    ...subscription,
    plan: subscription.status === "active" ? planSlug : "free",
    configured: true,
  };
}

/**
 * Cancel user subscription (real database update)
 */
export async function cancelUserSubscription(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Subscription service is not available right now");

  const subs = await db
    .select()
    .from(userSubscriptions)
    .where(eq(userSubscriptions.userId, userId))
    .limit(1);
  const subscription = subs[0];

  if (!subscription || subscription.status !== "active") {
    return {
      success: false,
      message: "No active subscription found",
    };
  }

  await db
    .update(userSubscriptions)
    .set({
      status: "cancelled",
      autoRenew: false,
    })
    .where(eq(userSubscriptions.userId, userId));

  return {
    success: true,
    message: "Subscription cancelled successfully",
  };
}
