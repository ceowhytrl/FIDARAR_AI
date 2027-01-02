/**
 * Platform state controlled from the Admin Panel.
 *
 * Everything here is in-memory until a database is connected:
 * settings, usage counters and the audit log reset when the server
 * restarts (on serverless, each instance has its own copy). The
 * admin panel says this honestly; nothing here is fake data — the
 * counters only move when real requests happen.
 */

export type FeatureKey =
  | "websiteBuilder"
  | "aiAgent"
  | "multiAi"
  | "guestChat"
  | "webSearch"
  | "youtubeSearch";
export type UsageKey =
  | "chat"
  | "websiteBuilder"
  | "aiAgent"
  | "multiAi"
  | "webSearch"
  | "youtubeSearch"
  | "liveTools";

export interface PlatformSettings {
  maintenance: boolean;
  announcement: { enabled: boolean; en: string; bn: string };
  features: Record<FeatureKey, boolean>;
  /** Guest chat messages allowed per IP per 10 minutes. */
  guestRateLimitPer10Min: number;
}

const settings: PlatformSettings = {
  maintenance: false,
  announcement: { enabled: false, en: "", bn: "" },
  features: {
    websiteBuilder: true,
    aiAgent: true,
    multiAi: true,
    guestChat: true,
    webSearch: true,
    youtubeSearch: true,
  },
  guestRateLimitPer10Min: 30,
};

export const platformStartedAt = new Date();

export function getPlatformSettings(): PlatformSettings {
  return {
    maintenance: settings.maintenance,
    announcement: { ...settings.announcement },
    features: { ...settings.features },
    guestRateLimitPer10Min: settings.guestRateLimitPer10Min,
  };
}

export function updatePlatformSettings(
  patch: Partial<{
    maintenance: boolean;
    announcement: { enabled: boolean; en: string; bn: string };
    features: Partial<Record<FeatureKey, boolean>>;
    guestRateLimitPer10Min: number;
  }>
): PlatformSettings {
  if (typeof patch.maintenance === "boolean") {
    settings.maintenance = patch.maintenance;
  }
  if (patch.announcement) {
    settings.announcement = {
      enabled: patch.announcement.enabled,
      en: patch.announcement.en.slice(0, 300),
      bn: patch.announcement.bn.slice(0, 300),
    };
  }
  if (patch.features) {
    for (const key of Object.keys(settings.features) as FeatureKey[]) {
      if (typeof patch.features[key] === "boolean") {
        settings.features[key] = patch.features[key] as boolean;
      }
    }
  }
  if (typeof patch.guestRateLimitPer10Min === "number") {
    settings.guestRateLimitPer10Min = Math.min(
      500,
      Math.max(1, Math.round(patch.guestRateLimitPer10Min))
    );
  }
  return getPlatformSettings();
}

/** Public, provider-free status for the user site banner. */
export function getPublicPlatformStatus() {
  return {
    maintenance: settings.maintenance,
    announcement:
      settings.announcement.enabled &&
      (settings.announcement.en.trim() || settings.announcement.bn.trim())
        ? { en: settings.announcement.en, bn: settings.announcement.bn }
        : null,
  };
}

export const maintenanceMessage = (language: "en" | "bn") =>
  language === "bn"
    ? "FIDARAR AI এখন রক্ষণাবেক্ষণের জন্য সাময়িক বন্ধ আছে। কিছুক্ষণ পরে আবার চেষ্টা করো।"
    : "FIDARAR AI is briefly down for maintenance. Please try again in a little while.";

export const featureOffMessage = (language: "en" | "bn") =>
  language === "bn"
    ? "এই সুবিধাটি এখন সাময়িক বন্ধ আছে। পরে আবার চেষ্টা করো।"
    : "This feature is temporarily switched off. Please try again later.";

// ---- Usage counters (real requests only) ----

interface UsageBucket {
  total: number;
  today: number;
  day: string;
  success: number;
  failure: number;
  totalMs: number;
  timedCount: number;
}

const usage: Record<UsageKey, UsageBucket> = {
  chat: freshBucket(),
  websiteBuilder: freshBucket(),
  aiAgent: freshBucket(),
  multiAi: freshBucket(),
  webSearch: freshBucket(),
  youtubeSearch: freshBucket(),
  liveTools: freshBucket(),
};

function freshBucket(): UsageBucket {
  return {
    total: 0,
    today: 0,
    day: todayKey(),
    success: 0,
    failure: 0,
    totalMs: 0,
    timedCount: 0,
  };
}

function todayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function recordUsage(
  key: UsageKey,
  outcome: "success" | "failure",
  durationMs?: number
) {
  const bucket = usage[key];
  const today = todayKey();
  if (bucket.day !== today) {
    bucket.day = today;
    bucket.today = 0;
  }
  bucket.total += 1;
  bucket.today += 1;
  if (outcome === "success") bucket.success += 1;
  else bucket.failure += 1;
  if (typeof durationMs === "number" && durationMs >= 0) {
    bucket.totalMs += durationMs;
    bucket.timedCount += 1;
  }
}

export function getUsageOverview() {
  const today = todayKey();
  const rows = (Object.keys(usage) as UsageKey[]).map(key => {
    const bucket = usage[key];
    const decided = bucket.success + bucket.failure;
    return {
      key,
      total: bucket.total,
      today: bucket.day === today ? bucket.today : 0,
      success: bucket.success,
      failure: bucket.failure,
      successRate: decided > 0 ? Math.round((bucket.success / decided) * 100) : null,
      avgMs:
        bucket.timedCount > 0
          ? Math.round(bucket.totalMs / bucket.timedCount)
          : null,
    };
  });
  return { countingSince: platformStartedAt.toISOString(), rows };
}

// ---- Audit log (admin actions, in-memory) ----

export interface AuditEntry {
  at: string;
  action: string;
  detail: string;
}

const auditLog: AuditEntry[] = [];

export function recordAudit(action: string, detail = "") {
  auditLog.unshift({
    at: new Date().toISOString(),
    action,
    detail: detail.slice(0, 200),
  });
  if (auditLog.length > 100) auditLog.length = 100;
}

export function getAuditLog(): AuditEntry[] {
  return [...auditLog];
}

/** Test helper: restore defaults between test cases. */
export function resetPlatformStateForTests() {
  settings.maintenance = false;
  settings.announcement = { enabled: false, en: "", bn: "" };
  settings.features = {
    websiteBuilder: true,
    aiAgent: true,
    multiAi: true,
    guestChat: true,
    webSearch: true,
    youtubeSearch: true,
  };
  settings.guestRateLimitPer10Min = 30;
  for (const key of Object.keys(usage) as UsageKey[]) usage[key] = freshBucket();
  auditLog.length = 0;
}
