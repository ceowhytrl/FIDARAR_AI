/**
 * Usage Quotas System
 * Manages monthly usage limits for free and paid tier users
 */

import { getDb } from "./db.js";
import { userUsageStats } from "../drizzle/schema.js";
import { eq } from "drizzle-orm";

export interface UserQuota {
  userId: number;
  tier: "free" | "starter" | "premium" | "enterprise";
  videoMinutesLimit: number;
  imageGenerationsLimit: number;
  videoMinutesUsed: number;
  imageGenerationsUsed: number;
  resetDate: Date;
}

// Monthly quotas by tier
export const TIER_QUOTAS = {
  free: {
    videoMinutesLimit: 10, // 10 minutes per month
    imageGenerationsLimit: 5, // 5 images per month
    description: "Free tier with basic limits",
  },
  starter: {
    videoMinutesLimit: 60, // 60 minutes per month
    imageGenerationsLimit: 50, // 50 images per month
    description: "Starter tier with moderate limits",
  },
  premium: {
    videoMinutesLimit: 500, // 500 minutes per month
    imageGenerationsLimit: 500, // 500 images per month
    description: "Premium tier with high limits",
  },
  enterprise: {
    videoMinutesLimit: Infinity, // Unlimited
    imageGenerationsLimit: Infinity, // Unlimited
    description: "Enterprise tier with unlimited usage",
  },
};

export type QuotaTier = keyof typeof TIER_QUOTAS;

// The userUsageStats.tier column uses "pro" where this module's public
// API historically used "premium"; map between the two spellings.
function toPublicTier(dbTier: string | null | undefined): QuotaTier {
  if (dbTier === "pro" || dbTier === "premium") return "premium";
  if (dbTier === "starter" || dbTier === "enterprise") return dbTier;
  return "free";
}

function toDbTier(tier: QuotaTier): "free" | "starter" | "pro" | "enterprise" {
  return tier === "premium" ? "pro" : tier;
}

function nextResetAfter(from: Date): Date {
  return new Date(from.getFullYear(), from.getMonth() + 1, 1);
}

/**
 * Get user's current usage quota
 */
export async function getUserQuota(userId: number): Promise<UserQuota | null> {
  const db = await getDb();
  if (!db) return null;
  const stats = await db
    .select()
    .from(userUsageStats)
    .where(eq(userUsageStats.userId, userId))
    .limit(1);

  if (!stats || stats.length === 0) {
    return null;
  }

  const stat = stats[0];
  const now = new Date();
  const tier = toPublicTier(stat.tier);
  // lastResetDate records when counters were last reset; the next reset
  // falls on the first day of the following month.
  const resetDate = nextResetAfter(stat.lastResetDate);

  // Check if quota should be reset (new month)
  if (now >= resetDate) {
    await db
      .update(userUsageStats)
      .set({
        videoEditingMinutesThisMonth: 0,
        imageGenerationThisMonth: 0,
        lastResetDate: now,
      })
      .where(eq(userUsageStats.userId, userId));

    return {
      userId,
      tier,
      videoMinutesLimit: TIER_QUOTAS[tier].videoMinutesLimit,
      imageGenerationsLimit: TIER_QUOTAS[tier].imageGenerationsLimit,
      videoMinutesUsed: 0,
      imageGenerationsUsed: 0,
      resetDate: nextResetAfter(now),
    };
  }

  return {
    userId,
    tier,
    videoMinutesLimit: TIER_QUOTAS[tier].videoMinutesLimit,
    imageGenerationsLimit: TIER_QUOTAS[tier].imageGenerationsLimit,
    videoMinutesUsed: stat.videoEditingMinutesThisMonth || 0,
    imageGenerationsUsed: stat.imageGenerationThisMonth || 0,
    resetDate,
  };
}

/**
 * Check if user can perform video editing
 */
export async function canUserEditVideo(userId: number, durationMinutes: number): Promise<boolean> {
  const quota = await getUserQuota(userId);
  if (!quota) return false;

  const remainingMinutes = quota.videoMinutesLimit - quota.videoMinutesUsed;
  return remainingMinutes >= durationMinutes;
}

/**
 * Check if user can generate image
 */
export async function canUserGenerateImage(userId: number): Promise<boolean> {
  const quota = await getUserQuota(userId);
  if (!quota) return false;

  const remainingGenerations = quota.imageGenerationsLimit - quota.imageGenerationsUsed;
  return remainingGenerations > 0;
}

/**
 * Record video editing usage
 */
export async function recordVideoUsage(userId: number, durationMinutes: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const quota = await getUserQuota(userId);

  if (!quota) {
    // Create new quota record
    await db.insert(userUsageStats).values({
      userId,
      tier: "free",
      videoEditingMinutesThisMonth: durationMinutes,
      imageGenerationThisMonth: 0,
      lastResetDate: new Date(),
    });
  } else {
    // Update existing quota
    await db
      .update(userUsageStats)
      .set({
        videoEditingMinutesThisMonth: (quota.videoMinutesUsed || 0) + durationMinutes,
      })
      .where(eq(userUsageStats.userId, userId));
  }
}

/**
 * Record image generation usage
 */
export async function recordImageUsage(userId: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const quota = await getUserQuota(userId);

  if (!quota) {
    // Create new quota record
    await db.insert(userUsageStats).values({
      userId,
      tier: "free",
      videoEditingMinutesThisMonth: 0,
      imageGenerationThisMonth: 1,
      lastResetDate: new Date(),
    });
  } else {
    // Update existing quota
    await db
      .update(userUsageStats)
      .set({
        imageGenerationThisMonth: (quota.imageGenerationsUsed || 0) + 1,
      })
      .where(eq(userUsageStats.userId, userId));
  }
}

/**
 * Get quota usage percentage
 */
export async function getQuotaUsagePercentage(userId: number): Promise<{
  videoUsagePercent: number;
  imageUsagePercent: number;
}> {
  const quota = await getUserQuota(userId);
  if (!quota) {
    return { videoUsagePercent: 0, imageUsagePercent: 0 };
  }

  const videoUsagePercent =
    quota.videoMinutesLimit === Infinity
      ? 0
      : (quota.videoMinutesUsed / quota.videoMinutesLimit) * 100;

  const imageUsagePercent =
    quota.imageGenerationsLimit === Infinity
      ? 0
      : (quota.imageGenerationsUsed / quota.imageGenerationsLimit) * 100;

  return {
    videoUsagePercent: Math.min(videoUsagePercent, 100),
    imageUsagePercent: Math.min(imageUsagePercent, 100),
  };
}

/**
 * Get upgrade recommendation based on usage
 */
export async function getUpgradeRecommendation(userId: number): Promise<string | null> {
  const { videoUsagePercent, imageUsagePercent } = await getQuotaUsagePercentage(userId);

  if (videoUsagePercent > 80 || imageUsagePercent > 80) {
    return "You're using 80%+ of your monthly quota. Consider upgrading to Premium for higher limits!";
  }

  if (videoUsagePercent > 50 || imageUsagePercent > 50) {
    return "You're using 50%+ of your monthly quota. Premium tier offers 10x more usage!";
  }

  return null;
}

/**
 * Upgrade user tier
 */
export async function upgradeUserTier(userId: number, newTier: "starter" | "premium" | "enterprise"): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const values = {
    tier: toDbTier(newTier),
    videoEditingMinutesThisMonth: 0,
    imageGenerationThisMonth: 0,
    lastResetDate: new Date(),
  };
  // Upsert so upgrading a user with no stats row yet actually takes effect
  // instead of silently updating zero rows.
  await db
    .insert(userUsageStats)
    .values({ userId, ...values })
    .onDuplicateKeyUpdate({ set: values });
}
