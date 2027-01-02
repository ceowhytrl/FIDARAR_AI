import { and, desc, eq, gte, sql } from "drizzle-orm";
import { creditTransactions, userCredits } from "../drizzle/schema.js";
import { getDb, getUserSubscription } from "./db.js";
import { isDatabaseConfigured } from "./_core/env.js";

/**
 * Credit system (restored credit-deduction feature).
 *
 * Real storage: `userCredits` (one balance row per user) +
 * `creditTransactions` (append-only ledger), migration 0014.
 * Balance resets to the tier's daily allowance once per UTC day.
 *
 * Credits are the per-feature daily guard. The monthly plan message
 * limits (Free 50 / Pro 1,000 / Premium 3,000 in premiumSubscriptions)
 * stay in force separately — credits never raise or replace them.
 *
 * Without a database every balance operation fails honestly with
 * CREDITS_NOT_CONFIGURED; no balance is ever invented.
 */
export const CREDITS_NOT_CONFIGURED =
  "Credit balance storage is not configured";

export const isCreditsConfigured = () => isDatabaseConfigured();

/**
 * Daily credit allowance per tier. Prices mirror the real plans
 * (Free ৳0 / Pro ৳299 / Premium ৳999 per month); enterprise is not a
 * sold plan, so it has no price.
 */
export const CREDIT_CONFIG = {
  free: { dailyCredits: 100, price: 0 as number | null, currency: "BDT", tier: "free" },
  pro: { dailyCredits: 1000, price: 299 as number | null, currency: "BDT", tier: "pro" },
  premium: { dailyCredits: 5000, price: 999 as number | null, currency: "BDT", tier: "premium" },
  enterprise: { dailyCredits: Infinity, price: null as number | null, currency: "BDT", tier: "enterprise" },
};

/** Credit costs for different operations. */
export const CREDIT_COSTS = {
  "chat-free": 1,
  "chat-pro": 5,
  "chat-premium": 10,
  // Restored features
  "website-create": 20,
  "website-publish": 50,
  "agent-run": 10,
  "agent-step": 2,
  "multi-ai-compare": 5,
  "video-edit-free": 10,
  "video-edit-pro": 50,
  "video-edit-premium": 100,
  "image-gen-free": 5,
  "image-gen-pro": 20,
  "image-gen-premium": 50,
  "agent-create": 30,
  "agent-deploy": 100,
  "workflow-create": 15,
  "workflow-execute": 5,
  "model-upload": 200,
  "model-train": 500,
  "analytics-export": 10,
  "report-generate": 20,
} as const;

export type CreditOperation = keyof typeof CREDIT_COSTS;

export interface UserCredits {
  userId: number;
  balance: number;
  dailyLimit: number;
  tier: string;
}

type PlanTier = "free" | "pro" | "premium";

const utcToday = () => new Date().toISOString().slice(0, 10);

async function requireDb() {
  const db = await getDb();
  if (!db) throw new Error(CREDITS_NOT_CONFIGURED);
  return db;
}

/** Tier follows the user's real subscription plan (free when none). */
async function resolveTier(userId: number): Promise<PlanTier> {
  try {
    const subscription = await getUserSubscription(userId);
    if (subscription?.plan === "pro" || subscription?.plan === "premium") {
      return subscription.plan;
    }
  } catch {
    // No subscription row / table yet: free tier is the honest default.
  }
  return "free";
}

/**
 * Load the user's credit row, creating it on first use and applying
 * the daily reset when the UTC date has rolled over.
 */
async function ensureCreditRow(userId: number) {
  const db = await requireDb();
  const tier = await resolveTier(userId);
  const dailyLimit = CREDIT_CONFIG[tier].dailyCredits;
  const today = utcToday();

  const rows = await db
    .select()
    .from(userCredits)
    .where(eq(userCredits.userId, userId))
    .limit(1);

  if (rows.length === 0) {
    await db.insert(userCredits).values({
      userId,
      balance: dailyLimit,
      tier,
      lastResetDate: today,
    });
    await db.insert(creditTransactions).values({
      userId,
      amount: dailyLimit,
      type: "reset",
      reason: "daily-allowance",
      balanceAfter: dailyLimit,
    });
    return { balance: dailyLimit, tier, dailyLimit };
  }

  const row = rows[0];
  if (row.lastResetDate !== today || row.tier !== tier) {
    await db
      .update(userCredits)
      .set({ balance: dailyLimit, tier, lastResetDate: today })
      .where(eq(userCredits.userId, userId));
    await db.insert(creditTransactions).values({
      userId,
      amount: dailyLimit - row.balance,
      type: "reset",
      reason: "daily-allowance",
      balanceAfter: dailyLimit,
    });
    return { balance: dailyLimit, tier, dailyLimit };
  }

  return { balance: row.balance, tier, dailyLimit };
}

export async function getUserCredits(userId: number): Promise<UserCredits> {
  const { balance, tier, dailyLimit } = await ensureCreditRow(userId);
  return { userId, balance, dailyLimit, tier };
}

/**
 * Deduct credits atomically: the UPDATE only applies when the balance
 * covers the amount, so parallel requests cannot overspend.
 */
export async function deductCredits(
  userId: number,
  amount: number,
  reason: string
): Promise<{ success: boolean; message: string; balance: number; reason?: string }> {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error("Credit amount must be a positive whole number");
  }
  const db = await requireDb();
  const current = await ensureCreditRow(userId);
  if (current.balance < amount) {
    return { success: false, message: "Not enough credits", balance: current.balance, reason };
  }
  const result = await db
    .update(userCredits)
    .set({ balance: sql`${userCredits.balance} - ${amount}` })
    .where(and(eq(userCredits.userId, userId), gte(userCredits.balance, amount)));
  const affected = (result as unknown as [{ affectedRows?: number }])[0]?.affectedRows;
  if (!affected) {
    const fresh = await getUserCredits(userId);
    return { success: false, message: "Not enough credits", balance: fresh.balance, reason };
  }
  const balanceAfter = current.balance - amount;
  await db.insert(creditTransactions).values({
    userId,
    amount: -amount,
    type: "deduction",
    reason: reason.slice(0, 255),
    balanceAfter,
  });
  return { success: true, message: "Credits deducted", balance: balanceAfter, reason };
}

/** Add bonus credits (admin action; caller checks the role). */
export async function addBonusCredits(
  userId: number,
  amount: number,
  reason: string
): Promise<{ success: boolean; message: string; balance: number; reason?: string }> {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error("Credit amount must be a positive whole number");
  }
  const db = await requireDb();
  const current = await ensureCreditRow(userId);
  await db
    .update(userCredits)
    .set({ balance: sql`${userCredits.balance} + ${amount}` })
    .where(eq(userCredits.userId, userId));
  const balanceAfter = current.balance + amount;
  await db.insert(creditTransactions).values({
    userId,
    amount,
    type: "bonus",
    reason: reason.slice(0, 255),
    balanceAfter,
  });
  return { success: true, message: "Bonus credits added", balance: balanceAfter, reason };
}

/** Check balance without deducting. */
export async function canAffordCredits(userId: number, amount: number) {
  const credits = await getUserCredits(userId);
  return {
    canAfford: credits.balance >= amount,
    required: amount,
    available: credits.balance,
    shortfall: Math.max(0, amount - credits.balance),
  };
}

/**
 * Deduct the configured cost of an operation for a signed-in user.
 * Returns null when credits are not configured (no database) so
 * guest/demo flows keep working unchanged.
 */
export async function deductForOperation(userId: number, operation: CreditOperation) {
  if (!isCreditsConfigured()) return null;
  return deductCredits(userId, CREDIT_COSTS[operation], operation);
}

export function getCreditCost(operation: string): number {
  return CREDIT_COSTS[operation as CreditOperation] || 0;
}

export function getTierInfo(tier: string) {
  return CREDIT_CONFIG[tier as keyof typeof CREDIT_CONFIG] ?? CREDIT_CONFIG.free;
}

export function calculateModelCost(
  modelTier: "free" | "pro" | "premium",
  duration: number = 1
): number {
  const costKey = `chat-${modelTier}` as CreditOperation;
  return (CREDIT_COSTS[costKey] || 1) * duration;
}

/** Real ledger history from creditTransactions (newest first). */
export async function getCreditTransactionHistory(userId: number, limit: number = 50) {
  const db = await requireDb();
  const rows = await db
    .select()
    .from(creditTransactions)
    .where(eq(creditTransactions.userId, userId))
    .orderBy(desc(creditTransactions.id))
    .limit(Math.min(Math.max(limit, 1), 200));
  return {
    userId,
    transactions: rows.map(row => ({
      id: String(row.id),
      amount: row.amount,
      type: row.type,
      reason: row.reason,
      balanceAfter: row.balanceAfter,
      timestamp: row.createdAt,
    })),
    total: rows.length,
  };
}
