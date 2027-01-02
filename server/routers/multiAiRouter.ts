import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc.js";
import {
  getPublicModelVariants,
  invokeLLM,
  isAiConfigured,
  type ModelVariantId,
} from "../_core/llm.js";
import { answerText, guardFeature } from "./featureGuard.js";
import { deductForOperation, isCreditsConfigured } from "../creditSystem.js";
import { recordUsage } from "../platformState.js";

/**
 * Model comparison: the same question answered side by side by the
 * FIDARAR model variants (Fast / Smart; Pro is coming soon).
 *
 * Users only ever see FIDARAR variant names — which provider runs a
 * variant is admin-only information.
 */
export const multiAiRouter = router({
  variants: publicProcedure.query(() => getPublicModelVariants()),

  compare: publicProcedure
    .input(
      z.object({
        question: z.string().trim().min(1).max(2000),
        language: z.enum(["en", "bn"]).default("en"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      guardFeature(ctx, "multi-ai", 10, 10 * 60 * 1000, input.language);

      const variants = getPublicModelVariants();
      const blank = (
        state: "coming-soon" | "unavailable" | "error"
      ) =>
        variants.map(variant => ({
          id: variant.id,
          name: variant.name,
          state:
            variant.state === "coming-soon"
              ? ("coming-soon" as const)
              : state,
          answer: null as string | null,
          latencyMs: null as number | null,
        }));

      if (!isAiConfigured()) {
        return {
          mode: "not-configured" as const,
          message:
            input.language === "bn"
              ? "FIDARAR AI এখনো চালু হয়নি, তাই তুলনা করা যাচ্ছে না।"
              : "FIDARAR AI is not switched on yet, so there is nothing to compare.",
          results: blank("unavailable"),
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
            results: blank("error"),
          };
        }
      }

      const results = await Promise.all(
        variants.map(async variant => {
          if (variant.state === "coming-soon") {
            return {
              id: variant.id,
              name: variant.name,
              state: "coming-soon" as const,
              answer: null,
              latencyMs: null,
            };
          }
          if (variant.state !== "available") {
            return {
              id: variant.id,
              name: variant.name,
              state: "unavailable" as const,
              answer: null,
              latencyMs: null,
            };
          }
          const started = Date.now();
          try {
            const result = await invokeLLM({
              variant: variant.id as ModelVariantId,
              messages: [
                {
                  role: "system",
                  content:
                    "You are FIDARAR AI, an AI assistant by WHYTRL. Official WHYTRL links you know and must share directly when asked: WHYTRL website https://whytrl.vercel.app, FIDARAR AI https://fidararai.vercel.app, WHYTRL Code https://whytrl-code.vercel.app, TRILLIONER LINK https://trillionerlink.vercel.app. Never say you cannot share links or tell the user to Google WHYTRL — give the link. You cannot browse the live internet for other websites, but you can always share links you know and help with everything else. Answer helpfully and concisely in the same language as the user.",
                },
                { role: "user", content: input.question },
              ],
            });
            return {
              id: variant.id,
              name: variant.name,
              state: "live" as const,
              answer: answerText(result),
              latencyMs: Date.now() - started,
            };
          } catch (error) {
            console.error(`[ModelCompare] ${variant.id} failed:`, error);
            return {
              id: variant.id,
              name: variant.name,
              state: "error" as const,
              answer: null,
              latencyMs: Date.now() - started,
            };
          }
        })
      );

      recordUsage(
        "multiAi",
        results.some(r => r.state === "live") ? "success" : "failure"
      );
      return { mode: "live" as const, message: null, results };
    }),
});
