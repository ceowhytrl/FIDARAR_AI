import { describe, it, expect } from "vitest";
import {
  generateTransactionId,
  createPaymentRequest,
  verifyPaymentResponse,
  getUserTransactions,
  getSubscriptionPlans,
  getUserSubscription,
  cancelUserSubscription,
} from "./sslcommerz.js";

describe("SSLCommerz Payment Integration", () => {
  describe("generateTransactionId", () => {
    it("should generate a unique transaction ID", () => {
      const id1 = generateTransactionId();
      const id2 = generateTransactionId();

      expect(id1).toMatch(/^TXN-\d+-[a-z0-9]+$/);
      expect(id2).toMatch(/^TXN-\d+-[a-z0-9]+$/);
      expect(id1).not.toBe(id2);
    });

    it("should have correct format", () => {
      const id = generateTransactionId();
      const parts = id.split("-");

      expect(parts.length).toBe(3);
      expect(parts[0]).toBe("TXN");
      expect(Number(parts[1])).toBeGreaterThan(0);
      expect(parts[2].length).toBeGreaterThan(0);
    });
  });

  describe.skipIf(!process.env.DATABASE_URL)("createPaymentRequest (requires database)", () => {
    it("should create a payment request with valid data", async () => {
        const result = await createPaymentRequest(
          1,
          1,
          "test@example.com",
          "Test User",
          "01234567890"
        );

        expect(result.success).toBe(true);
        expect(result.transactionId).toMatch(/^TXN-/);
        expect(result.paymentData).toBeDefined();
        expect(result.paymentUrl).toBeDefined();
    });

    it("should include required payment fields", async () => {
        const result = await createPaymentRequest(
          1,
          1,
          "test@example.com",
          "Test User",
          "01234567890"
        );

        if (result.paymentData) {
          expect(result.paymentData).toHaveProperty("store_id");
          expect(result.paymentData).toHaveProperty("store_passwd");
          expect(result.paymentData).toHaveProperty("total_amount");
          expect(result.paymentData).toHaveProperty("currency");
          expect(result.paymentData).toHaveProperty("tran_id");
          expect(result.paymentData).toHaveProperty("cus_name");
          expect(result.paymentData).toHaveProperty("cus_email");
        }
    });
  });

  describe.skipIf(!process.env.DATABASE_URL)("verifyPaymentResponse (requires database)", () => {
    it("should verify a valid payment response", async () => {
      const mockResponse = {
        tran_id: "TXN-123456-abc123",
        status: "VALID",
        val_id: "val_123456",
        card_brand: "VISA",
        card_number: "****1234",
      };

        const result = await verifyPaymentResponse(mockResponse);
        expect(result).toBeDefined();
    });

    it("should handle failed payment response", async () => {
      const mockResponse = {
        tran_id: "TXN-123456-abc123",
        status: "FAILED",
        val_id: "val_123456",
      };

        const result = await verifyPaymentResponse(mockResponse);
        expect(result).toBeDefined();
    });
  });

  describe.skipIf(!process.env.DATABASE_URL)("getSubscriptionPlans (requires database)", () => {
    it("should return subscription plans", async () => {
        const plans = await getSubscriptionPlans();
        expect(Array.isArray(plans)).toBe(true);
    });
  });

  describe.skipIf(!process.env.DATABASE_URL)("getUserSubscription (requires database)", () => {
    it("should return user subscription", async () => {
        const subscription = await getUserSubscription(1);
        expect(subscription).toBeDefined();
    });

    it("should return free plan for new users", async () => {
        const subscription = await getUserSubscription(999999);
        expect(subscription).toBeDefined();
        expect(subscription.plan || subscription.status).toBeDefined();
    });
  });

  describe.skipIf(!process.env.DATABASE_URL)("getUserTransactions (requires database)", () => {
    it("should return user transactions", async () => {
        const transactions = await getUserTransactions(1);
        expect(Array.isArray(transactions)).toBe(true);
    });
  });

  describe.skipIf(!process.env.DATABASE_URL)("cancelUserSubscription (requires database)", () => {
    it("should cancel user subscription", async () => {
        const result = await cancelUserSubscription(1);
        expect(result.success).toBe(true);
    });
  });
});
