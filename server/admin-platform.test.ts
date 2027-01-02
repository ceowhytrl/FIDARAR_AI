import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import { createApiApp } from "./_core/app.js";
import {
  getAuditLog,
  getPublicPlatformStatus,
  getUsageOverview,
  recordUsage,
  resetPlatformStateForTests,
  updatePlatformSettings,
} from "./platformState.js";

const PROVIDER_LEAK =
  /openai|gemini|groq|hugging\s?face|gpt-|llama|flash-lite|chatgpt|claude|perplexity/i;

describe("platform state (admin controls)", () => {
  beforeAll(() => resetPlatformStateForTests());
  afterAll(() => resetPlatformStateForTests());

  it("maintenance and announcement show in public status, no provider leak", () => {
    updatePlatformSettings({
      maintenance: true,
      announcement: { enabled: true, en: "Hello", bn: "হ্যালো" },
    });
    const status = getPublicPlatformStatus();
    expect(status.maintenance).toBe(true);
    expect(status.announcement).toEqual({ en: "Hello", bn: "হ্যালো" });
    expect(JSON.stringify(status)).not.toMatch(PROVIDER_LEAK);
    updatePlatformSettings({
      maintenance: false,
      announcement: { enabled: false, en: "", bn: "" },
    });
    expect(getPublicPlatformStatus().announcement).toBeNull();
  });

  it("feature toggles and guest limit update and clamp", () => {
    const settings = updatePlatformSettings({
      features: { websiteBuilder: false },
      guestRateLimitPer10Min: 9999,
    });
    expect(settings.features.websiteBuilder).toBe(false);
    expect(settings.features.guestChat).toBe(true);
    expect(settings.guestRateLimitPer10Min).toBe(500);
  });

  it("usage counters record real outcomes and average time", () => {
    recordUsage("chat", "success", 1000);
    recordUsage("chat", "failure", 3000);
    const chat = getUsageOverview().rows.find(r => r.key === "chat");
    expect(chat?.total).toBe(2);
    expect(chat?.today).toBe(2);
    expect(chat?.successRate).toBe(50);
    expect(chat?.avgMs).toBe(2000);
  });
});

describe("admin settings API", () => {
  let server: Server;
  let base = "";
  const previous = process.env.ADMIN_PANEL_PASSWORD;

  beforeAll(async () => {
    process.env.ADMIN_PANEL_PASSWORD = "test-admin-password-123";
    resetPlatformStateForTests();
    server = createApiApp().listen(0);
    await new Promise<void>(resolve => server.once("listening", resolve));
    const address = server.address();
    base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
  });

  afterAll(async () => {
    resetPlatformStateForTests();
    if (previous === undefined) delete process.env.ADMIN_PANEL_PASSWORD;
    else process.env.ADMIN_PANEL_PASSWORD = previous;
    await new Promise<void>(resolve => server.close(() => resolve()));
  });

  it("settings and overview need auth (401)", async () => {
    const settings = await fetch(`${base}/api/admin/settings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ maintenance: true }),
    });
    expect(settings.status).toBe(401);
    const overview = await fetch(`${base}/api/admin/overview`);
    expect(overview.status).toBe(401);
  });

  it("login, change settings, audit log records it, chat respects maintenance", async () => {
    const login = await fetch(`${base}/api/admin/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: "test-admin-password-123" }),
    });
    expect(login.status).toBe(200);
    const cookie = login.headers.get("set-cookie")?.split(";")[0] ?? "";
    expect(cookie).toContain("fidarar_admin=");

    const change = await fetch(`${base}/api/admin/settings`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({
        maintenance: true,
        announcement: { enabled: true, en: "Hi", bn: "হাই" },
      }),
    });
    expect(change.status).toBe(200);

    const overviewRes = await fetch(`${base}/api/admin/overview`, {
      headers: { cookie },
    });
    const overview = (await overviewRes.json()) as {
      settings: { maintenance: boolean };
      auditLog: Array<{ action: string }>;
      usage: { rows: unknown[] };
      plans: Array<{ name: string; price: string }>;
    };
    expect(overview.settings.maintenance).toBe(true);
    expect(overview.auditLog.some(e => e.action === "login")).toBe(true);
    expect(overview.auditLog.some(e => e.action === "settings")).toBe(true);
    expect(overview.usage.rows.length).toBe(6);
    expect(overview.plans.map(p => p.price)).toContain("299");

    // Guest chat gets the polite maintenance message (no provider names).
    const chat = await fetch(`${base}/api/chat/stream`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "hello" }),
    });
    const chatText = await chat.text();
    expect(chatText).toContain("maintenance");
    expect(chatText).not.toMatch(PROVIDER_LEAK);

    // Public status carries the announcement, provider-free.
    const status = (await (
      await fetch(`${base}/api/platform/status`)
    ).json()) as { maintenance: boolean; announcement: { en: string } };
    expect(status.maintenance).toBe(true);
    expect(status.announcement.en).toBe("Hi");
    expect(JSON.stringify(status)).not.toMatch(PROVIDER_LEAK);
    expect(getAuditLog().length).toBeGreaterThan(0);
  });
});
