/**
 * Payment Service - Unified payment handling for all gateways
 *
 * Honesty rules:
 * - No mock payment URLs, and credentials/tokens are never placed in a
 *   URL returned to the client.
 * - Gateways without a real integration (bKash, Nagad, Rocket) report
 *   "not available yet" instead of fake success, even if env vars exist.
 * - Stripe and SSLCommerz run for real when configured, and report
 *   "not configured yet" when they are not.
 */

import Stripe from "stripe";
import {
  createPaymentRequest,
  verifyPaymentResponse,
  SSLCOMMERZ_NOT_CONFIGURED_MESSAGE,
} from "./sslcommerz.js";

interface PaymentInitiateRequest {
  userId: number;
  amount: number;
  currency: string;
  planId: number;
  gateway: "stripe" | "sslcommerz" | "bkash" | "nagad" | "rocket";
  description?: string;
  metadata?: Record<string, string>;
}

interface PaymentVerifyRequest {
  transactionId: string;
  gateway: "stripe" | "sslcommerz" | "bkash" | "nagad" | "rocket";
  paymentId?: string;
  token?: string;
}

interface PaymentResponse {
  success: boolean;
  transactionId: string;
  paymentUrl?: string;
  clientSecret?: string;
  message: string;
}

interface VerifyResponse {
  success: boolean;
  status: "pending" | "completed" | "failed";
  message: string;
  amount?: number;
}

export const STRIPE_NOT_CONFIGURED_MESSAGE =
  "Card payment is not configured yet";

function getStripeClient(): Stripe | null {
  const key = (process.env.STRIPE_SECRET_KEY || "").trim();
  if (!key) return null;
  return new Stripe(key);
}

/**
 * Initialize Stripe payment (real PaymentIntent when configured)
 */
export async function initiateStripePayment(
  request: PaymentInitiateRequest
): Promise<PaymentResponse> {
  const stripe = getStripeClient();
  if (!stripe) {
    return {
      success: false,
      transactionId: "",
      message: STRIPE_NOT_CONFIGURED_MESSAGE,
    };
  }
  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(request.amount * 100),
      currency: request.currency.toLowerCase(),
      description:
        request.description || `Subscription Plan - User ${request.userId}`,
      metadata: {
        userId: request.userId.toString(),
        planId: request.planId.toString(),
        ...request.metadata,
      },
    });

    return {
      success: true,
      transactionId: paymentIntent.id,
      clientSecret: paymentIntent.client_secret || "",
      message: "Payment intent created successfully",
    };
  } catch (error) {
    console.error("Stripe payment error:", error);
    return {
      success: false,
      transactionId: "",
      message: "Failed to initiate card payment",
    };
  }
}

/**
 * Initiate SSLCommerz payment via the real session API.
 * The amount is taken from the plan row in the database (inside
 * createPaymentRequest), and only the GatewayPageURL comes back.
 */
export async function initiateSSLCommerzPayment(
  request: PaymentInitiateRequest
): Promise<PaymentResponse> {
  try {
    const result = await createPaymentRequest(
      request.userId,
      request.planId,
      request.metadata?.customerEmail || "",
      request.metadata?.customerName || "Customer",
      request.metadata?.customerPhone || ""
    );
    return {
      success: true,
      transactionId: result.transactionId,
      paymentUrl: result.paymentUrl,
      message: "SSLCommerz payment initiated",
    };
  } catch (error) {
    console.error("SSLCommerz payment error:", error);
    const message =
      error instanceof Error &&
      error.message === SSLCOMMERZ_NOT_CONFIGURED_MESSAGE
        ? SSLCOMMERZ_NOT_CONFIGURED_MESSAGE
        : "Failed to initiate SSLCommerz payment";
    return { success: false, transactionId: "", message };
  }
}

/**
 * bKash / Nagad / Rocket have no real API integration in this codebase
 * yet. Report that honestly instead of returning a mock payment URL.
 */
export async function initiateBkashPayment(
  _request: PaymentInitiateRequest
): Promise<PaymentResponse> {
  return {
    success: false,
    transactionId: "",
    message: "bKash payment is not available yet",
  };
}

export async function initiateNagadPayment(
  _request: PaymentInitiateRequest
): Promise<PaymentResponse> {
  return {
    success: false,
    transactionId: "",
    message: "Nagad payment is not available yet",
  };
}

export async function initiateRocketPayment(
  _request: PaymentInitiateRequest
): Promise<PaymentResponse> {
  return {
    success: false,
    transactionId: "",
    message: "Rocket payment is not available yet",
  };
}

/**
 * Initiate payment with any gateway
 */
export async function initiatePayment(
  request: PaymentInitiateRequest
): Promise<PaymentResponse> {
  switch (request.gateway) {
    case "stripe":
      return initiateStripePayment(request);
    case "sslcommerz":
      return initiateSSLCommerzPayment(request);
    case "bkash":
      return initiateBkashPayment(request);
    case "nagad":
      return initiateNagadPayment(request);
    case "rocket":
      return initiateRocketPayment(request);
    default:
      return {
        success: false,
        transactionId: "",
        message: "Unknown payment gateway",
      };
  }
}

/**
 * Verify Stripe payment (real PaymentIntent lookup when configured)
 */
export async function verifyStripePayment(
  paymentIntentId: string
): Promise<VerifyResponse> {
  const stripe = getStripeClient();
  if (!stripe) {
    return {
      success: false,
      status: "failed",
      message: STRIPE_NOT_CONFIGURED_MESSAGE,
    };
  }
  try {
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
    const succeeded = paymentIntent.status === "succeeded";
    const failed =
      paymentIntent.status === "canceled" ||
      paymentIntent.status === "requires_payment_method";
    return {
      success: succeeded,
      status: succeeded ? "completed" : failed ? "failed" : "pending",
      message: `Payment status: ${paymentIntent.status}`,
      amount: paymentIntent.amount ? paymentIntent.amount / 100 : undefined,
    };
  } catch (error) {
    console.error("Stripe verification error:", error);
    return {
      success: false,
      status: "failed",
      message: "Failed to verify card payment",
    };
  }
}

/**
 * Verify payment with any gateway.
 * SSLCommerz verification needs the provider val_id (paymentId) and is
 * confirmed server-to-server; bKash/Nagad/Rocket verification is not
 * implemented and never claims success.
 */
export async function verifyPayment(
  request: PaymentVerifyRequest
): Promise<VerifyResponse> {
  switch (request.gateway) {
    case "stripe":
      return verifyStripePayment(request.transactionId);
    case "sslcommerz": {
      if (!request.paymentId) {
        return {
          success: false,
          status: "pending",
          message:
            "SSLCommerz verification requires the validation ID (val_id)",
        };
      }
      try {
        const result = await verifyPaymentResponse({
          tran_id: request.transactionId,
          val_id: request.paymentId,
        });
        return {
          success: result.success && result.status === "completed",
          status:
            result.status === "completed"
              ? "completed"
              : result.status === "failed" || result.status === "cancelled"
                ? "failed"
                : "pending",
          message: result.message,
        };
      } catch (error) {
        console.error("SSLCommerz verification error:", error);
        return {
          success: false,
          status: "pending",
          message: "SSLCommerz verification is temporarily unavailable",
        };
      }
    }
    case "bkash":
      return {
        success: false,
        status: "pending",
        message: "bKash verification is not available yet",
      };
    case "nagad":
      return {
        success: false,
        status: "pending",
        message: "Nagad verification is not available yet",
      };
    case "rocket":
      return {
        success: false,
        status: "pending",
        message: "Rocket verification is not available yet",
      };
    default:
      return {
        success: false,
        status: "failed",
        message: "Unknown payment gateway",
      };
  }
}
