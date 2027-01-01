import type { Request, Response } from "express";
import {
  getSslCommerzConfig,
  isSslCommerzConfigured,
  validatePaymentWithProvider,
  verifyPaymentResponse,
  verifySslCommerzHash,
} from "./sslcommerz.js";

/**
 * SSLCommerz Webhook / IPN Handler
 *
 * The payload's claimed status is never trusted on its own:
 * - If an IPN hash (verify_sign) is present it must verify.
 * - Completion is only recorded after the SSLCommerz validation API
 *   confirms the payment by val_id (inside verifyPaymentResponse).
 * - When SSLCommerz is not configured the endpoint says so (503)
 *   instead of pretending the webhook was processed.
 */

function parseWebhookBody(body: unknown): Record<string, string> {
  if (!body) return {};
  if (Buffer.isBuffer(body)) {
    return parseWebhookBody(body.toString("utf8"));
  }
  if (typeof body === "string") {
    const trimmed = body.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object") {
        return Object.fromEntries(
          Object.entries(parsed).map(([k, v]) => [k, String(v ?? "")])
        );
      }
    } catch {
      // Not JSON; SSLCommerz IPN is form-encoded.
    }
    return Object.fromEntries(new URLSearchParams(trimmed).entries());
  }
  if (typeof body === "object") {
    return Object.fromEntries(
      Object.entries(body as Record<string, unknown>).map(([k, v]) => [
        k,
        String(v ?? ""),
      ])
    );
  }
  return {};
}

export async function handleSSLCommerzWebhook(req: Request, res: Response) {
  try {
    if (!isSslCommerzConfigured()) {
      console.error("[Webhook] SSLCommerz is not configured; IPN ignored");
      return res
        .status(503)
        .json({ success: false, error: "Payment webhook is not configured" });
    }

    const payload = parseWebhookBody(req.body);

    console.log("[Webhook] Received IPN:", {
      tran_id: payload.tran_id,
      status: payload.status,
    });

    if (!payload.tran_id) {
      return res
        .status(400)
        .json({ success: false, error: "Missing transaction id" });
    }

    // Reject forged IPNs early when a hash is supplied.
    if (payload.verify_sign && payload.verify_key) {
      const { storePassword } = getSslCommerzConfig();
      if (!verifySslCommerzHash(payload, storePassword)) {
        console.error("[Webhook] Invalid IPN hash for:", payload.tran_id);
        return res
          .status(400)
          .json({ success: false, error: "Invalid signature" });
      }
    }

    // Server-to-server validation + state change (or no change when the
    // payment cannot be confirmed).
    const result = await verifyPaymentResponse(payload);

    return res.json({ success: result.success, message: result.message });
  } catch (error) {
    console.error("[Webhook] Error processing webhook:", error);
    return res
      .status(500)
      .json({ success: false, error: "Internal server error" });
  }
}

/**
 * Validate a payment with SSLCommerz by val_id (server-to-server).
 * Returns true only when the provider confirms VALID/VALIDATED for the
 * given transaction. A pending local record is not proof of payment.
 */
export async function validateSSLCommerzPayment(
  transactionId: string,
  validationId: string
): Promise<boolean> {
  if (!isSslCommerzConfigured() || !validationId) {
    return false;
  }
  const validation = await validatePaymentWithProvider(validationId);
  if (!validation) return false;
  const status = String(validation.status || "").toUpperCase();
  return (
    (status === "VALID" || status === "VALIDATED") &&
    validation.tran_id === transactionId
  );
}
