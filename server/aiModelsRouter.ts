import { z } from "zod";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc.js";
import {
  getDefaultVariant,
  getPublicModelVariants,
  invokeLLM,
  type ModelVariantId,
} from "./_core/llm.js";
import { answerText } from "./routers/featureGuard.js";

/**
 * AI models router — FIDARAR model variants only.
 *
 * Users choose between FIDARAR Fast / Smart / Pro. Which provider or
 * real model runs a variant is admin-only information and is never
 * returned by this router.
 */

const variantEnum = z.enum(["fidarar-fast", "fidarar-smart", "fidarar-pro"]);

function variantInfo(id: ModelVariantId) {
  const variant = getPublicModelVariants().find(v => v.id === id);
  return {
    id,
    name: variant?.name ?? id,
    description: variant?.descriptionEn ?? "",
    icon: "✨",
    configured: variant?.state === "available",
    state: variant?.state ?? "unavailable",
  };
}

export const aiModelsRouter = router({
  getAvailableModels: publicProcedure.query(() =>
    getPublicModelVariants()
      .filter(variant => variant.state === "available")
      .map(variant => variantInfo(variant.id))
  ),

  getActiveModel: publicProcedure.query(() =>
    variantInfo(getDefaultVariant())
  ),

  setActiveModel: protectedProcedure
    .input(z.object({ model: variantEnum }))
    .mutation(({ input }) => {
      const info = variantInfo(input.model);
      if (!info.configured) {
        throw new Error("This FIDARAR model is not available yet.");
      }
      // Per-user choice lives in the client (localStorage); the server
      // default is an admin setting, not changed from here.
      return {
        success: true,
        activeModel: input.model,
        message: `${info.name} selected`,
      };
    }),

  chat: protectedProcedure
    .input(
      z.object({
        messages: z
          .array(
            z.object({
              role: z.enum(["user", "assistant", "system"]),
              content: z.string().max(4000),
            })
          )
          .max(20),
        model: variantEnum.optional(),
        maxTokens: z.number().optional(),
        temperature: z.number().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const started = Date.now();
      const result = await invokeLLM({
        variant: input.model,
        messages: input.messages,
        maxTokens: input.maxTokens,
      });
      return {
        model: input.model ?? getDefaultVariant(),
        content: answerText(result),
        tokens: result.usage?.total_tokens ?? 0,
        responseTime: Date.now() - started,
      };
    }),

  compareModels: protectedProcedure
    .input(
      z.object({
        messages: z
          .array(
            z.object({
              role: z.enum(["user", "assistant", "system"]),
              content: z.string().max(4000),
            })
          )
          .max(20),
        models: z.array(variantEnum).optional(),
        maxTokens: z.number().optional(),
        temperature: z.number().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const ids =
        input.models ??
        getPublicModelVariants()
          .filter(variant => variant.state === "available")
          .map(variant => variant.id);
      return Promise.all(
        ids.map(async id => {
          const started = Date.now();
          try {
            const result = await invokeLLM({
              variant: id,
              messages: input.messages,
              maxTokens: input.maxTokens,
            });
            return {
              model: id,
              modelName: variantInfo(id).name,
              content: answerText(result),
              tokens: result.usage?.total_tokens ?? 0,
              responseTime: Date.now() - started,
              error: null as string | null,
            };
          } catch {
            return {
              model: id,
              modelName: variantInfo(id).name,
              content: "",
              tokens: 0,
              responseTime: Date.now() - started,
              error: "This FIDARAR model could not answer right now.",
            };
          }
        })
      );
    }),

  getPerformanceStats: protectedProcedure.query(() =>
    [] as Array<{
      model: string;
      modelName: string;
      totalRequests: number;
      averageTokens: number;
      averageResponseTime: number;
      errorRate: number;
    }>
  ),

  getBestPerformingModel: publicProcedure.query(() =>
    variantInfo(getDefaultVariant())
  ),

  getModelConfig: protectedProcedure
    .input(z.object({ model: variantEnum }))
    .query(({ input }) => {
      const info = variantInfo(input.model);
      return {
        model: input.model,
        name: info.name,
        configured: info.configured,
        status: info.configured ? "ready" : info.state,
      };
    }),

  getAllModelConfigs: publicProcedure.query(() =>
    getPublicModelVariants().map(variant => ({
      model: variant.id,
      name: variant.name,
      description: variant.descriptionEn,
      icon: "✨",
      configured: variant.state === "available",
      status: variant.state === "available" ? "ready" : variant.state,
    }))
  ),

  selectBestModelAuto: publicProcedure
    .input(
      z.object({
        prioritizeSpeed: z.boolean().optional(),
        prioritizeAccuracy: z.boolean().optional(),
        maxErrorRate: z.number().optional(),
        maxResponseTime: z.number().optional(),
      })
    )
    .query(({ input }) => ({
      model: input.prioritizeAccuracy
        ? ("fidarar-smart" as const)
        : ("fidarar-fast" as const),
      reason: input.prioritizeAccuracy
        ? "Deeper answers"
        : "Fast everyday answers",
    })),

  getModelRanking: publicProcedure.query(() =>
    getPublicModelVariants().map((variant, index) => ({
      model: variant.id,
      name: variant.name,
      rank: index + 1,
    }))
  ),

  getPerformanceReport: publicProcedure.query(() => ({
    models: getPublicModelVariants().map(variant => ({
      model: variant.id,
      name: variant.name,
      state: variant.state,
    })),
  })),

  getFastestModel: publicProcedure.query(() => variantInfo("fidarar-fast")),

  getMostReliableModel: publicProcedure.query(() =>
    variantInfo(getDefaultVariant())
  ),
});
