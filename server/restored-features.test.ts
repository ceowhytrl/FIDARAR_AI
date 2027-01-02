import { describe, expect, it } from "vitest";
import { appRouter } from "./routers.js";
import type { TrpcContext } from "./_core/context.js";
import { extractHtml } from "./routers/websiteBuilderRouter.js";
import { parsePlan } from "./routers/aiAgentRouter.js";
import { checkRateLimit } from "./routers/featureGuard.js";
import { getProviderStatuses } from "./_core/llm.js";
import {
  CREDIT_CONFIG,
  calculateModelCost,
  deductForOperation,
  getCreditCost,
} from "./creditSystem.js";

const guestContext = (): TrpcContext =>
  ({
    user: null,
    req: { protocol: "https", headers: {} },
    res: { clearCookie: () => {} },
  }) as unknown as TrpcContext;

const noAiKey =
  !process.env.OPENAI_API_KEY &&
  !process.env.GOOGLE_GEMINI_API_KEY &&
  !process.env.GEMINI_API_KEY &&
  !process.env.GROQ_API_KEY &&
  !process.env.HF_TOKEN &&
  !process.env.HUGGINGFACE_API_KEY;
const noDb = !process.env.DATABASE_URL;

describe("website builder HTML extraction", () => {
  const page =
    "<!DOCTYPE html><html><head><title>Tea</title></head><body><h1>Tea stall</h1><p>Menu and prices for everyone.</p></body></html>";

  it("accepts a plain HTML document", () => {
    expect(extractHtml(page)).toBe(page);
  });

  it("unwraps markdown fences and leading chatter", () => {
    expect(extractHtml("Here is your site:\n```html\n" + page + "\n```")).toBe(page);
  });

  it("rejects replies without a real document", () => {
    expect(extractHtml("Sorry, I cannot build that.")).toBeNull();
    expect(extractHtml("<html></html>")).toBeNull();
  });
});

describe("ai agent plan parsing", () => {
  it("parses numbered steps and caps the count", () => {
    const raw = Array.from({ length: 9 }, (_, i) => `${i + 1}. Step number ${i + 1} here`).join("\n");
    const steps = parsePlan(raw);
    expect(steps).toHaveLength(6);
    expect(steps[0]).toBe("Step number 1 here");
  });

  it("drops empty and tiny lines", () => {
    expect(parsePlan("\n- \n1. Write the introduction\n")).toEqual([
      "Write the introduction",
    ]);
  });
});

describe("feature rate guard", () => {
  it("allows up to the limit, then blocks inside the window", () => {
    const key = `test-${Date.now()}-${Math.random()}`;
    expect(checkRateLimit(key, 2, 60_000, 1_000)).toBe(true);
    expect(checkRateLimit(key, 2, 60_000, 2_000)).toBe(true);
    expect(checkRateLimit(key, 2, 60_000, 3_000)).toBe(false);
    // After the window passes, requests are allowed again.
    expect(checkRateLimit(key, 2, 60_000, 200_000)).toBe(true);
  });
});

describe("provider status honesty", () => {
  it("never exposes keys and reports configuration truthfully", () => {
    for (const provider of getProviderStatuses()) {
      expect(provider).not.toHaveProperty("apiKey");
      expect(["not-configured", "unknown", "live", "error"]).toContain(
        provider.state
      );
      if (!provider.configured) expect(provider.state).toBe("not-configured");
    }
  });
});

describe("credit configuration", () => {
  it("prices mirror the real BDT plans", () => {
    expect(CREDIT_CONFIG.free.price).toBe(0);
    expect(CREDIT_CONFIG.pro.price).toBe(299);
    expect(CREDIT_CONFIG.premium.price).toBe(999);
    expect(CREDIT_CONFIG.enterprise.price).toBeNull();
  });

  it("restored features have server-side costs", () => {
    expect(getCreditCost("website-create")).toBe(20);
    expect(getCreditCost("agent-run")).toBe(10);
    expect(getCreditCost("multi-ai-compare")).toBe(5);
    expect(calculateModelCost("pro")).toBe(5);
  });

  it.skipIf(!noDb)("deduction is a no-op without a database, never fake", async () => {
    await expect(deductForOperation(1, "website-create")).resolves.toBeNull();
  });
});

describe.skipIf(!noAiKey)("restored features without an AI key stay honest", () => {
  it("website builder reports not-configured", async () => {
    const caller = appRouter.createCaller(guestContext());
    const result = await caller.websiteBuilder.generate({
      prompt: "A tea stall website",
      language: "en",
    });
    expect(result.mode).toBe("not-configured");
    expect(result.html).toBeNull();
  });

  it("ai agent reports not-configured", async () => {
    const caller = appRouter.createCaller(guestContext());
    const result = await caller.aiAgent.plan({
      task: "Plan my study routine",
      language: "bn",
    });
    expect(result.mode).toBe("not-configured");
    expect(result.steps).toEqual([]);
  });

  it("model compare lists FIDARAR variants as not configured", async () => {
    const caller = appRouter.createCaller(guestContext());
    const result = await caller.multiAi.compare({
      question: "Hello?",
      language: "en",
    });
    expect(result.mode).toBe("not-configured");
    expect(result.results.map(r => r.id)).toEqual([
      "fidarar-fast",
      "fidarar-smart",
      "fidarar-pro",
    ]);
    expect(result.results.every(r => r.answer === null)).toBe(true);
  });
});

describe("model status + credits status endpoints", () => {
  it("public model status returns FIDARAR variants only", async () => {
    const caller = appRouter.createCaller(guestContext());
    const result = await caller.modelStatus.status();
    expect(result.variants.map(v => v.name)).toEqual([
      "FIDARAR Fast",
      "FIDARAR Smart",
      "FIDARAR Pro",
    ]);
    expect(JSON.stringify(result)).not.toMatch(
      /openai|gemini|groq|hugging\s?face|gpt-|llama/i
    );
  });

  it.skipIf(!noDb)("credits status is honestly unconfigured without a DB", async () => {
    const caller = appRouter.createCaller(guestContext());
    const result = await caller.creditDeduction.status();
    expect(result.configured).toBe(false);
    expect(result.costs.find(c => c.operation === "website-create")?.cost).toBe(20);
    expect(result.tiers.find(t => t.tier === "pro")?.priceBdt).toBe(299);
  });
});
