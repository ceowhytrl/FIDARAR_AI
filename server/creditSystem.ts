/**
 * NOTE: there is no credit-balance table (userCredits) in drizzle/schema.ts,
 * and no existing column can hold a daily balance without corrupting the
 * monthly usage counters. Balance operations therefore fail honestly with
 * a not-configured error instead of inventing a balance. Add a userCredits
 * table to the schema to enable them.
 */
const CREDITS_NOT_CONFIGURED =
  "Credit balance storage is not configured";

/**
 * Credit System Configuration
 * Daily credit allocation per tier
 */
export const CREDIT_CONFIG = {
  free: {
    dailyCredits: 100,
    price: 0,
    tier: "free",
  },
  pro: {
    dailyCredits: 1000,
    price: 9.99,
    tier: "pro",
  },
  premium: {
    dailyCredits: 5000,
    price: 29.99,
    tier: "premium",
  },
  enterprise: {
    dailyCredits: Infinity,
    price: 99.99,
    tier: "enterprise",
  },
};

/**
 * Credit costs for different operations
 */
export const CREDIT_COSTS = {
  // Chat operations
  "chat-free": 1, // Gemini Flash, DeepSeek, Qwen, GPT Mini
  "chat-pro": 5, // Pro models
  "chat-premium": 10, // Premium models

  // Video editing
  "video-edit-free": 10,
  "video-edit-pro": 50,
  "video-edit-premium": 100,

  // Image generation
  "image-gen-free": 5,
  "image-gen-pro": 20,
  "image-gen-premium": 50,

  // Website builder
  "website-create": 20,
  "website-publish": 50,

  // AI agent creation
  "agent-create": 30,
  "agent-deploy": 100,

  // Automation workflow
  "workflow-create": 15,
  "workflow-execute": 5,

  // Custom model upload
  "model-upload": 200,
  "model-train": 500,

  // Analytics
  "analytics-export": 10,
  "report-generate": 20,
};

export interface UserCredits {
  userId: number;
  balance: number;
  dailyLimit: number;
  tier: string;
}

/**
 * Get user's current credit balance.
 * Throws until a credit-balance table exists in the schema (see top note).
 */
export async function getUserCredits(userId: number): Promise<UserCredits> {
  void userId;
  throw new Error(CREDITS_NOT_CONFIGURED);
}

/**
 * Deduct credits from user's balance.
 * Throws until a credit-balance table exists in the schema (see top note).
 */
export async function deductCredits(
  userId: number,
  amount: number,
  reason: string
): Promise<{ success: boolean; message: string; balance: number; reason?: string }> {
  void userId;
  void amount;
  void reason;
  throw new Error(CREDITS_NOT_CONFIGURED);
}

/**
 * Add bonus credits to user.
 * Throws until a credit-balance table exists in the schema (see top note).
 */
export async function addBonusCredits(
  userId: number,
  amount: number,
  reason: string
): Promise<{ success: boolean; message: string; balance: number; reason?: string }> {
  void userId;
  void amount;
  void reason;
  throw new Error(CREDITS_NOT_CONFIGURED);
}

/**
 * Get credit cost for an operation
 */
export function getCreditCost(operation: string): number {
  return CREDIT_COSTS[operation as keyof typeof CREDIT_COSTS] || 0;
}

/**
 * Get tier info
 */
export function getTierInfo(tier: string) {
  const tierConfig = CREDIT_CONFIG[tier as keyof typeof CREDIT_CONFIG];
  if (!tierConfig) {
    return CREDIT_CONFIG.free;
  }
  return tierConfig;
}

/**
 * Calculate cost for model usage
 */
export function calculateModelCost(modelTier: "free" | "pro" | "premium", duration: number = 1): number {
  const costKey = `chat-${modelTier}` as keyof typeof CREDIT_COSTS;
  const baseCost = CREDIT_COSTS[costKey] || 1;
  return baseCost * duration;
}

/**
 * Get all credit transactions for user.
 * No credit-transaction table exists in the schema, so there is no recorded
 * history to return; this returns an empty list rather than mock data.
 */
export async function getCreditTransactionHistory(userId: number, limit: number = 50) {
  void limit;
  return {
    userId,
    transactions: [] as Array<{
      id: string;
      amount: number;
      type: string;
      reason: string;
      timestamp: Date;
    }>,
    total: 0,
  };
}
