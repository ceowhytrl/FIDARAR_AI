import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "../_core/context.js";
import {
  featureOffMessage,
  getPlatformSettings,
  maintenanceMessage,
  type FeatureKey,
} from "../platformState.js";

/**
 * Small in-memory sliding-window rate guard for the restored public
 * AI features (website builder, agent, multi-AI). It protects the
 * shared AI quota from one visitor looping generations.
 *
 * Honest limit: on serverless each instance has its own memory, so
 * this is a best-effort guard, not a hard global quota. Signed-in
 * users are additionally bounded by credit deduction when a database
 * is configured.
 */
const buckets = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now()
): boolean {
  const cutoff = now - windowMs;
  const hits = (buckets.get(key) ?? []).filter(at => at > cutoff);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);
  // Keep the map from growing without bound on long-lived servers.
  if (buckets.size > 5000) {
    for (const [bucketKey, times] of buckets) {
      if (times.every(at => at <= cutoff)) buckets.delete(bucketKey);
    }
  }
  return true;
}

export function clientKey(ctx: TrpcContext): string {
  if (ctx.user) return `user:${ctx.user.id}`;
  const forwarded = ctx.req?.headers?.["x-forwarded-for"];
  const ip =
    (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(",")[0]?.trim() ||
    (ctx.req as { ip?: string } | undefined)?.ip ||
    "unknown";
  return `ip:${ip}`;
}

const featureKeyFor = (feature: string): FeatureKey | null =>
  feature === "website-builder"
    ? "websiteBuilder"
    : feature.startsWith("ai-agent")
      ? "aiAgent"
      : feature === "multi-ai"
        ? "multiAi"
        : null;

export function guardFeature(
  ctx: TrpcContext,
  feature: string,
  limit: number,
  windowMs: number,
  language: "en" | "bn"
) {
  const platform = getPlatformSettings();
  if (platform.maintenance) {
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: maintenanceMessage(language),
    });
  }
  const key = featureKeyFor(feature);
  if (key && !platform.features[key]) {
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: featureOffMessage(language),
    });
  }
  if (!checkRateLimit(`${feature}:${clientKey(ctx)}`, limit, windowMs)) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message:
        language === "bn"
          ? "অনেকবার চেষ্টা হয়েছে। একটু পরে আবার চেষ্টা করো।"
          : "Too many requests. Please wait a little and try again.",
    });
  }
}

export const isBanglaText = (text: string) => /[\u0980-\u09FF]/.test(text);

/** Extract the text answer from an invokeLLM result. */
export function answerText(result: {
  choices: Array<{ message: { content: unknown } }>;
}): string {
  const content = result.choices[0]?.message?.content;
  return typeof content === "string" ? content : "";
}
