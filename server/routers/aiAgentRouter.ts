import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc.js";
import { invokeLLM, isAiConfigured } from "../_core/llm.js";
import { answerText, guardFeature } from "./featureGuard.js";
import { deductForOperation, isCreditsConfigured } from "../creditSystem.js";
import { recordUsage } from "../platformState.js";

/**
 * AI Agent (restored feature, rebuilt without Manus).
 *
 * Honest scope: this agent thinks and writes — it plans a task into
 * steps, then works through each step with the LLM and shows the real
 * result of every step. It does NOT browse the web, run code, or use
 * external tools, and it never pretends to. The client drives the
 * steps one by one, so Stop works between steps.
 */

const MAX_STEPS = 6;

export function parsePlan(raw: string): string[] {
  const steps = raw
    .split("\n")
    .map(line => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(line => line.length >= 3 && line.length <= 300);
  return steps.slice(0, MAX_STEPS);
}

const notConfigured = (language: "en" | "bn") => ({
  mode: "not-configured" as const,
  message:
    language === "bn"
      ? "AI এজেন্ট এখনো চালু হয়নি — সার্ভারে AI কী বসানো হয়নি।"
      : "The AI Agent is not switched on yet — no AI key is set on the server.",
});

export const aiAgentRouter = router({
  status: publicProcedure.query(() => ({
    configured: isAiConfigured(),
    creditsConfigured: isCreditsConfigured(),
    maxSteps: MAX_STEPS,
  })),

  /** Step 0: turn the task into a short, real plan. */
  plan: publicProcedure
    .input(
      z.object({
        task: z.string().trim().min(3).max(2000),
        language: z.enum(["en", "bn"]).default("en"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (/[\u0980-\u09FF]/.test(input.task)) input = { ...input, language: "bn" as const };
      guardFeature(ctx, "ai-agent-plan", 10, 10 * 60 * 1000, input.language);
      if (!isAiConfigured()) {
        return { ...notConfigured(input.language), steps: [] as string[] };
      }
      if (ctx.user && isCreditsConfigured()) {
        const charge = await deductForOperation(ctx.user.id, "agent-run");
        if (charge && !charge.success) {
          return {
            mode: "not-enough-credits" as const,
            steps: [] as string[],
            message:
              input.language === "bn"
                ? `আজকের ক্রেডিট শেষ (বাকি ${charge.balance})।`
                : `Out of credits for today (${charge.balance} left).`,
          };
        }
      }
      try {
        const result = await invokeLLM({
          messages: [
            {
              role: "system",
              content: [
                "You are the FIDARAR AI Agent by WHYTRL.",
                `Break the user's task into at most ${MAX_STEPS} concrete steps you can complete by thinking and writing (no web browsing, no code execution, no external tools).`,
                "Reply with ONLY the steps, one per line, numbered. No introduction.",
                input.language === "bn"
                  ? "Write the steps ONLY in Bangla (বাংলা লিপিতে). No English sentences."
                  : "Write the steps in English.",
              ].join(" "),
            },
            { role: "user", content: input.task },
          ],
          maxTokens: 512,
        });
        const steps = parsePlan(answerText(result));
        if (steps.length === 0) throw new Error("empty plan");
        return { mode: "live" as const, steps, message: null };
      } catch (error) {
        console.error("[AIAgent] plan failed:", error);
        return {
          mode: "error" as const,
          steps: [] as string[],
          message:
            input.language === "bn"
              ? "দুঃখিত, AI এখন পরিকল্পনা তৈরি করতে পারছে না। আবার চেষ্টা করো।"
              : "Sorry, the AI cannot make a plan right now. Please try again.",
        };
      }
    }),

  /** One step of the plan, with the results of earlier steps as context. */
  runStep: publicProcedure
    .input(
      z.object({
        task: z.string().trim().min(3).max(2000),
        step: z.string().trim().min(3).max(300),
        stepIndex: z.number().int().min(0).max(MAX_STEPS - 1),
        totalSteps: z.number().int().min(1).max(MAX_STEPS),
        previousResults: z.array(z.string().max(4000)).max(MAX_STEPS).default([]),
        language: z.enum(["en", "bn"]).default("en"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (/[\u0980-\u09FF]/.test(input.task)) input = { ...input, language: "bn" as const };
      guardFeature(ctx, "ai-agent-step", 40, 10 * 60 * 1000, input.language);
      if (!isAiConfigured()) {
        return { ...notConfigured(input.language), result: null };
      }
      if (ctx.user && isCreditsConfigured()) {
        const charge = await deductForOperation(ctx.user.id, "agent-step");
        if (charge && !charge.success) {
          return {
            mode: "not-enough-credits" as const,
            result: null,
            message:
              input.language === "bn"
                ? `আজকের ক্রেডিট শেষ (বাকি ${charge.balance})।`
                : `Out of credits for today (${charge.balance} left).`,
          };
        }
      }
      const context =
        input.previousResults.length > 0
          ? `\n\nResults of earlier steps:\n${input.previousResults
              .map((text, i) => `Step ${i + 1}: ${text}`)
              .join("\n\n")}`
          : "";
      try {
        const result = await invokeLLM({
          messages: [
            {
              role: "system",
              content: [
                "You are the FIDARAR AI Agent by WHYTRL, working through a plan step by step.",
                "Complete ONLY the current step, concretely and usefully. Do not claim to browse, run code, or use tools — you think and write.",
                input.language === "bn"
                  ? "Write ONLY in Bangla (বাংলা লিপিতে), plain text, no markdown headings or asterisks. Do not repeat the step title."
                  : "Write in English, plain text, no markdown headings or asterisks. Do not repeat the step title.",
              ].join(" "),
            },
            {
              role: "user",
              content: `Task: ${input.task}\n\nCurrent step (${input.stepIndex + 1} of ${input.totalSteps}): ${input.step}${context}`,
            },
          ],
        });
        const text = answerText(result).trim();
        if (!text) throw new Error("empty step result");
        recordUsage("aiAgent", "success");
        return { mode: "live" as const, result: text, message: null };
      } catch (error) {
        recordUsage("aiAgent", "failure");
        console.error("[AIAgent] step failed:", error);
        return {
          mode: "error" as const,
          result: null,
          message:
            input.language === "bn"
              ? "এই ধাপটা শেষ করা যায়নি। আবার চেষ্টা করো।"
              : "This step could not be completed. Please try again.",
        };
      }
    }),
});
