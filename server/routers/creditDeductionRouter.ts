import { z } from "zod";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc.js";
import {
  CREDIT_CONFIG,
  CREDIT_COSTS,
  canAffordCredits,
  deductCredits,
  getCreditTransactionHistory,
  getUserCredits,
  isCreditsConfigured,
} from "../creditSystem.js";

/**
 * Credit Deduction (restored feature).
 *
 * Balance, costs, affordability check, deduction and the real ledger
 * history — backed by userCredits + creditTransactions (migration
 * 0014). Without a database the status endpoint says so honestly and
 * balance endpoints return configured:false instead of a fake number.
 * Monthly plan message limits stay separate and unchanged.
 */

const FEATURE_COSTS = [
  "chat-free",
  "website-create",
  "agent-run",
  "agent-step",
  "multi-ai-compare",
] as const;

export const creditDeductionRouter = router({
  status: publicProcedure.query(() => ({
    configured: isCreditsConfigured(),
    costs: FEATURE_COSTS.map(operation => ({
      operation,
      cost: CREDIT_COSTS[operation],
    })),
    tiers: (["free", "pro", "premium"] as const).map(tier => ({
      tier,
      dailyCredits: CREDIT_CONFIG[tier].dailyCredits,
      priceBdt: CREDIT_CONFIG[tier].price,
    })),
  })),

  balance: protectedProcedure.query(async ({ ctx }) => {
    if (!isCreditsConfigured()) {
      return { configured: false as const, balance: null, dailyLimit: null, tier: null };
    }
    const credits = await getUserCredits(ctx.user.id);
    return {
      configured: true as const,
      balance: credits.balance,
      dailyLimit: credits.dailyLimit,
      tier: credits.tier,
    };
  }),

  canAfford: protectedProcedure
    .input(z.object({ operation: z.enum(FEATURE_COSTS) }))
    .query(async ({ ctx, input }) => {
      if (!isCreditsConfigured()) {
        return { configured: false as const, canAfford: null, cost: CREDIT_COSTS[input.operation] };
      }
      const check = await canAffordCredits(ctx.user.id, CREDIT_COSTS[input.operation]);
      return { configured: true as const, cost: CREDIT_COSTS[input.operation], ...check };
    }),

  /** Deduct a named feature's cost (server-side price, never client-set). */
  deduct: protectedProcedure
    .input(z.object({ operation: z.enum(FEATURE_COSTS) }))
    .mutation(async ({ ctx, input }) => {
      if (!isCreditsConfigured()) {
        return {
          configured: false as const,
          success: false,
          balance: null,
          message: "Credit system is not configured yet (no database).",
        };
      }
      const result = await deductCredits(
        ctx.user.id,
        CREDIT_COSTS[input.operation],
        input.operation
      );
      return { configured: true as const, ...result };
    }),

  history: protectedProcedure
    .input(z.object({ limit: z.number().int().min(1).max(100).default(30) }).optional())
    .query(async ({ ctx, input }) => {
      if (!isCreditsConfigured()) {
        return { configured: false as const, transactions: [] };
      }
      const history = await getCreditTransactionHistory(ctx.user.id, input?.limit ?? 30);
      return { configured: true as const, transactions: history.transactions };
    }),
});
