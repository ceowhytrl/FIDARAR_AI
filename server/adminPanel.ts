import { createHmac, timingSafeEqual } from "node:crypto";
import type { Express, NextFunction, Request, Response } from "express";
import { z } from "zod";
import {
  getAdminModelOverview,
  isAiConfigured,
  setDefaultVariant,
  setProviderEnabled,
} from "./_core/llm.js";
import {
  isAuthConfigured,
  isDatabaseConfigured,
  isPaymentConfigured,
} from "./_core/env.js";
import { isCreditsConfigured } from "./creditSystem.js";
import {
  getAuditLog,
  getPlatformSettings,
  getUsageOverview,
  platformStartedAt,
  recordAudit,
  updatePlatformSettings,
} from "./platformState.js";
import { getSubscriptionPlans } from "./sslcommerz.js";
import { isYouTubeConfigured } from "./youtubeSearch.js";

/**
 * Admin Panel API — completely separate from the user chat.
 *
 * Login uses the ADMIN_PANEL_PASSWORD server env var. There is no
 * default password: without the env var the panel only shows setup
 * instructions. A successful login sets a signed, httpOnly cookie.
 * Provider names/models are returned only behind this auth; keys
 * never leave the server.
 */

const COOKIE_NAME = "fidarar_admin";
const SESSION_MS = 12 * 60 * 60 * 1000;

export const isAdminConfigured = () =>
  (process.env.ADMIN_PANEL_PASSWORD ?? "").trim().length >= 8;

function signingKey(): string {
  return (
    process.env.JWT_SECRET?.trim() ||
    process.env.ADMIN_PANEL_PASSWORD?.trim() ||
    ""
  );
}

function sign(payload: string): string {
  return createHmac("sha256", signingKey()).update(payload).digest("base64url");
}

export function createAdminSessionToken(now = Date.now()): string {
  const payload = Buffer.from(
    JSON.stringify({ role: "admin", exp: now + SESSION_MS })
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyAdminSessionToken(
  token: string | undefined,
  now = Date.now()
): boolean {
  if (!token || !isAdminConfigured() || !signingKey()) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  const expected = sign(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { role?: string; exp?: number };
    return data.role === "admin" && typeof data.exp === "number" && data.exp > now;
  } catch {
    return false;
  }
}

/** Timing-safe password check (compares HMACs, never raw strings). */
export function checkAdminPassword(candidate: string): boolean {
  const expected = process.env.ADMIN_PANEL_PASSWORD?.trim() ?? "";
  if (!isAdminConfigured() || !candidate) return false;
  const key = signingKey() || "fidarar-admin";
  const a = createHmac("sha256", key).update(candidate).digest();
  const b = createHmac("sha256", key).update(expected).digest();
  return timingSafeEqual(a, b);
}

function cookieValue(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

export function isAdminRequest(req: Request): boolean {
  return verifyAdminSessionToken(cookieValue(req, COOKIE_NAME));
}

function isSecure(req: Request): boolean {
  return (
    req.protocol === "https" ||
    req.headers["x-forwarded-proto"] === "https"
  );
}

// Login rate limit: 5 attempts per IP per 10 minutes (in-memory).
const loginAttempts = new Map<string, number[]>();

export function loginRateLimited(ip: string, now = Date.now()): boolean {
  const recent = (loginAttempts.get(ip) ?? []).filter(
    at => now - at < 10 * 60 * 1000
  );
  loginAttempts.set(ip, recent);
  return recent.length >= 5;
}

export function recordLoginAttempt(ip: string, now = Date.now()) {
  const recent = (loginAttempts.get(ip) ?? []).filter(
    at => now - at < 10 * 60 * 1000
  );
  recent.push(now);
  loginAttempts.set(ip, recent);
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!isAdminConfigured()) {
    return res.status(503).json({ error: "not-configured" });
  }
  if (!isAdminRequest(req)) {
    return res.status(401).json({ error: "unauthorized" });
  }
  return next();
}

export function registerAdminPanel(app: Express) {
  app.get("/api/admin/session", (req, res) => {
    res.json({
      configured: isAdminConfigured(),
      authenticated: isAdminRequest(req),
    });
  });

  app.post("/api/admin/login", (req, res) => {
    if (!isAdminConfigured()) {
      return res.status(503).json({ error: "not-configured" });
    }
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    if (loginRateLimited(ip)) {
      return res.status(429).json({ error: "too-many-attempts" });
    }
    const parsed = z
      .object({ password: z.string().min(1).max(200) })
      .safeParse(req.body);
    if (!parsed.success || !checkAdminPassword(parsed.data.password)) {
      recordLoginAttempt(ip);
      recordAudit("login-failed", ip);
      return res.status(401).json({ error: "wrong-password" });
    }
    recordAudit("login", ip);
    res.cookie(COOKIE_NAME, createAdminSessionToken(), {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecure(req),
      path: "/",
      maxAge: SESSION_MS,
    });
    return res.json({ ok: true });
  });

  app.post("/api/admin/logout", (req, res) => {
    if (isAdminRequest(req)) recordAudit("logout");
    res.clearCookie(COOKIE_NAME, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecure(req),
      path: "/",
    });
    res.json({ ok: true });
  });

  app.get("/api/admin/overview", requireAdmin, async (_req, res) => {
    const plans = await getSubscriptionPlans().catch(() => ({
      plans: [],
      configured: false,
      paymentConfigured: false,
    }));
    res.json({
      ...getAdminModelOverview(),
      platform: {
        ai: isAiConfigured(),
        database: isDatabaseConfigured(),
        auth: isAuthConfigured(),
        payments: isPaymentConfigured(),
        credits: isCreditsConfigured(),
        // Key present or not — the key itself never leaves the server.
        youtubeSearch: isYouTubeConfigured(),
      },
      settings: getPlatformSettings(),
      usage: getUsageOverview(),
      auditLog: getAuditLog(),
      plans: plans.plans.map(plan => ({
        name: plan.name,
        price: plan.price,
        currency: plan.currency,
        features: plan.features,
      })),
      plansFromDatabase: plans.configured,
      health: {
        version: "1.0.0",
        startedAt: platformStartedAt.toISOString(),
        uptimeSeconds: Math.round(
          (Date.now() - platformStartedAt.getTime()) / 1000
        ),
      },
      // Honest note: settings/usage/audit live in memory until a
      // database is connected, so they reset when the server restarts.
      settingsStorage: "memory" as const,
      checkedAt: new Date().toISOString(),
    });
  });

  app.post("/api/admin/settings", requireAdmin, (req, res) => {
    const parsed = z
      .object({
        maintenance: z.boolean().optional(),
        announcement: z
          .object({
            enabled: z.boolean(),
            en: z.string().max(300),
            bn: z.string().max(300),
          })
          .optional(),
        features: z
          .object({
            websiteBuilder: z.boolean().optional(),
            aiAgent: z.boolean().optional(),
            multiAi: z.boolean().optional(),
            guestChat: z.boolean().optional(),
            webSearch: z.boolean().optional(),
            youtubeSearch: z.boolean().optional(),
          })
          .optional(),
        guestRateLimitPer10Min: z.number().int().min(1).max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "bad-request" });
    }
    const settings = updatePlatformSettings(parsed.data);
    recordAudit("settings", JSON.stringify(parsed.data));
    return res.json({ ok: true, settings });
  });

  app.post("/api/admin/providers/:id/toggle", requireAdmin, (req, res) => {
    const parsed = z.object({ enabled: z.boolean() }).safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "bad-request" });
    }
    const ok = setProviderEnabled(req.params.id, parsed.data.enabled);
    if (!ok) return res.status(404).json({ error: "unknown-provider" });
    recordAudit(
      "provider-toggle",
      `${req.params.id} -> ${parsed.data.enabled ? "on" : "off"}`
    );
    return res.json({ ok: true, ...getAdminModelOverview() });
  });

  app.post("/api/admin/default-variant", requireAdmin, (req, res) => {
    const parsed = z
      .object({ variant: z.string().min(1).max(50) })
      .safeParse(req.body);
    if (!parsed.success || !setDefaultVariant(parsed.data.variant)) {
      return res.status(400).json({ error: "bad-variant" });
    }
    recordAudit("default-variant", parsed.data.variant);
    return res.json({ ok: true, ...getAdminModelOverview() });
  });
}
