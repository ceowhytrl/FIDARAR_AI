import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import { appRouter } from "./routers.js";
import type { TrpcContext } from "./_core/context.js";
import {
  getAdminModelOverview,
  getPublicModelVariants,
  setDefaultVariant,
  setProviderEnabled,
} from "./_core/llm.js";
import {
  checkAdminPassword,
  createAdminSessionToken,
  verifyAdminSessionToken,
} from "./adminPanel.js";
import { createApiApp } from "./_core/app.js";

const PROVIDER_LEAK =
  /openai|gemini|groq|hugging\s?face|gpt-|llama|flash-lite|chatgpt|claude|perplexity/i;

const guestContext = (): TrpcContext =>
  ({
    user: null,
    req: { protocol: "https", headers: {} },
    res: { clearCookie: () => {} },
  }) as unknown as TrpcContext;

describe("FIDARAR model variants (user-facing)", () => {
  it("public variant list has FIDARAR names and no provider leak", () => {
    const variants = getPublicModelVariants();
    expect(variants.map(v => v.id)).toEqual([
      "fidarar-fast",
      "fidarar-smart",
      "fidarar-pro",
    ]);
    expect(JSON.stringify(variants)).not.toMatch(PROVIDER_LEAK);
    const pro = variants.find(v => v.id === "fidarar-pro");
    expect(pro?.state).toBe("coming-soon");
  });

  it("public tRPC model responses contain no provider names", async () => {
    const caller = appRouter.createCaller(guestContext());
    const status = await caller.modelStatus.status();
    const variants = await caller.multiAi.variants();
    const available = await caller.aiModels.getAvailableModels();
    const configs = await caller.aiModels.getAllModelConfigs();
    for (const payload of [status, variants, available, configs]) {
      expect(JSON.stringify(payload)).not.toMatch(PROVIDER_LEAK);
    }
  });

  it("admin overview carries the real mapping; Pro is unmapped", () => {
    const overview = getAdminModelOverview();
    expect(overview.providers.length).toBeGreaterThanOrEqual(4);
    const pro = overview.variants.find(v => v.id === "fidarar-pro");
    expect(pro?.comingSoon).toBe(true);
    expect(pro?.providerName).toBeNull();
    const fast = overview.variants.find(v => v.id === "fidarar-fast");
    expect(fast?.maxTokens).toBeLessThanOrEqual(2048);
  });

  it("default variant can change but never to Pro", () => {
    expect(setDefaultVariant("fidarar-smart")).toBe(true);
    expect(getPublicModelVariants().find(v => v.isDefault)?.id).toBe(
      "fidarar-smart"
    );
    expect(setDefaultVariant("fidarar-pro")).toBe(false);
    expect(setDefaultVariant("fidarar-fast")).toBe(true);
  });

  it("provider toggle validates ids", () => {
    expect(setProviderEnabled("no-such-provider", false)).toBe(false);
    expect(setProviderEnabled("groq", false)).toBe(true);
    expect(
      getAdminModelOverview().providers.find(p => p.id === "groq")?.enabled
    ).toBe(false);
    expect(setProviderEnabled("groq", true)).toBe(true);
  });
});

describe("admin panel auth", () => {
  const original = process.env.ADMIN_PANEL_PASSWORD;

  beforeAll(() => {
    process.env.ADMIN_PANEL_PASSWORD = "test-admin-password-123";
  });

  afterAll(() => {
    if (original === undefined) delete process.env.ADMIN_PANEL_PASSWORD;
    else process.env.ADMIN_PANEL_PASSWORD = original;
  });

  it("password check accepts only the right password", () => {
    expect(checkAdminPassword("test-admin-password-123")).toBe(true);
    expect(checkAdminPassword("wrong-password")).toBe(false);
    expect(checkAdminPassword("")).toBe(false);
  });

  it("session token verifies and rejects tampering/expiry", () => {
    const token = createAdminSessionToken();
    expect(verifyAdminSessionToken(token)).toBe(true);
    expect(verifyAdminSessionToken(`${token}x`)).toBe(false);
    expect(verifyAdminSessionToken(undefined)).toBe(false);
    const expired = createAdminSessionToken(Date.now() - 13 * 60 * 60 * 1000);
    expect(verifyAdminSessionToken(expired)).toBe(false);
  });

  describe("HTTP API", () => {
    let server: Server;
    let base: string;

    beforeAll(async () => {
      server = createApiApp().listen(0);
      await new Promise<void>(resolve => server.once("listening", resolve));
      const address = server.address();
      const port =
        typeof address === "object" && address ? address.port : 0;
      base = `http://127.0.0.1:${port}`;
    });

    afterAll(async () => {
      await new Promise<void>(resolve => server.close(() => resolve()));
    });

    it("overview without login is 401", async () => {
      const response = await fetch(`${base}/api/admin/overview`);
      expect(response.status).toBe(401);
    });

    it("toggle without login is 401", async () => {
      const response = await fetch(`${base}/api/admin/providers/groq/toggle`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: false }),
      });
      expect(response.status).toBe(401);
    });

    it("wrong password is rejected, right password logs in", async () => {
      const wrong = await fetch(`${base}/api/admin/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: "nope-nope-nope" }),
      });
      expect(wrong.status).toBe(401);

      const right = await fetch(`${base}/api/admin/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: "test-admin-password-123" }),
      });
      expect(right.status).toBe(200);
      const cookie = right.headers.get("set-cookie") ?? "";
      expect(cookie).toContain("fidarar_admin=");
      expect(cookie.toLowerCase()).toContain("httponly");

      const overview = await fetch(`${base}/api/admin/overview`, {
        headers: { cookie: cookie.split(";")[0] },
      });
      expect(overview.status).toBe(200);
      const data = (await overview.json()) as {
        providers: Array<{ name: string }>;
        variants: Array<{ id: string }>;
        platform: Record<string, boolean>;
      };
      expect(data.providers.length).toBeGreaterThanOrEqual(4);
      expect(data.variants.map(v => v.id)).toContain("fidarar-fast");
      expect(typeof data.platform.database).toBe("boolean");
    });

    it("chat stream with Pro variant answers honestly, no provider leak", async () => {
      const response = await fetch(`${base}/api/chat/stream`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: "Hello", variant: "fidarar-pro" }),
      });
      const text = await response.text();
      expect(text).toContain("not available");
      expect(text).not.toMatch(PROVIDER_LEAK);
    });
  });
});

describe("admin panel without env password", () => {
  it("no default password exists", () => {
    const original = process.env.ADMIN_PANEL_PASSWORD;
    delete process.env.ADMIN_PANEL_PASSWORD;
    try {
      expect(checkAdminPassword("admin")).toBe(false);
      expect(checkAdminPassword("password")).toBe(false);
      expect(verifyAdminSessionToken(createAdminSessionToken())).toBe(false);
    } finally {
      if (original !== undefined) process.env.ADMIN_PANEL_PASSWORD = original;
    }
  });
});
