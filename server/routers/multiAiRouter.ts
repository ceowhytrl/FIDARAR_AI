import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc.js";
import {
  getProviderStatuses,
  invokeLLMWithProvider,
} from "../_core/llm.js";
import { answerText, guardFeature } from "./featureGuard.js";
import { deductForOperation, isCreditsConfigured } from "../creditSystem.js";

/**
 * Multi-AI comparison (restored feature, rebuilt without Manus).
 *
 * The same question goes to every provider that actually has a key on
 * the server, in parallel, and the answers come back side by side.
 * Providers without a key are listed as not configured — their column
 * is never filled with a fake answer. Keys never reach the client;
 * only provider name, model name and status do.
 */
export const multiAiRouter = router({
  providers: publicProcedure.query(() => getProviderStatuses()),

  compare: publicProcedure
    .input(
      z.object({
        question: z.string().trim().min(1).max(2000),
        language: z.enum(["en", "bn"]).default("en"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      guardFeature(ctx, "multi-ai", 10, 10 * 60 * 1000, input.language);

      const statuses = getProviderStatuses();
      const configured = statuses.filter(p => p.configured);

      if (configured.length === 0) {
        return {
          mode: "not-configured" as const,
          message:
            input.language === "bn"
              ? "কোনো AI প্রোভাইডারের কী বসানো হয়নি, তাই তুলনা করা যাচ্ছে না।"
              : "No AI provider key is set on the server, so there is nothing to compare yet.",
          results: statuses.map(p => ({
            id: p.id,
            name: p.name,
            model: p.model,
            state: "not-configured" as const,
            answer: null,
            latencyMs: null,
          })),
        };
      }

      if (ctx.user && isCreditsConfigured()) {
        const charge = await deductForOperation(ctx.user.id, "multi-ai-compare");
        if (charge && !charge.success) {
          return {
            mode: "not-enough-credits" as const,
            message:
              input.language === "bn"
                ? `আজকের ক্রেডিট শেষ (বাকি ${charge.balance})।`
                : `Out of credits for today (${charge.balance} left).`,
            results: statuses.map(p => ({
              id: p.id,
              name: p.name,
              model: p.model,
              state: p.configured
                ? ("error" as const)
                : ("not-configured" as const),
              answer: null,
              latencyMs: null,
            })),
          };
        }
      }

      const results = await Promise.all(
        statuses.map(async provider => {
          if (!provider.configured) {
            return {
              id: provider.id,
              name: provider.name,
              model: provider.model,
              state: "not-configured" as const,
              answer: null,
              latencyMs: null,
            };
          }
          const started = Date.now();
          try {
            const result = await invokeLLMWithProvider(provider.id, {
              messages: [
                {
                  role: "system",
                  content:
                    "You are FIDARAR AI, an AI assistant by WHYTRL. Answer helpfully and concisely in the same language as the user.",
                },
                { role: "user", content: input.question },
              ],
            });
            return {
              id: provider.id,
              name: provider.name,
              model: provider.model,
              state: "live" as const,
              answer: answerText(result),
              latencyMs: Date.now() - started,
            };
          } catch (error) {
            console.error(`[MultiAI] ${provider.name} failed:`, error);
            return {
              id: provider.id,
              name: provider.name,
              model: provider.model,
              state: "error" as const,
              answer: null,
              latencyMs: Date.now() - started,
            };
          }
        })
      );

      return { mode: "live" as const, message: null, results };
    }),
});
