/**
 * Model Selection Router
 * Handles AI model selection, configuration, and routing
 */

import { router, publicProcedure, protectedProcedure } from "./_core/trpc.js";
import { z } from "zod";

// Model configuration schema
const ModelConfigSchema = z.object({
  modelId: z.string(),
  name: z.string(),
  provider: z.string(),
  apiKey: z.string().optional(),
  isActive: z.boolean(),
  priority: z.number(),
  fallbackModels: z.array(z.string()),
  rateLimits: z.object({
    requestsPerMinute: z.number(),
    tokensPerDay: z.number(),
  }),
});

type ModelConfig = z.infer<typeof ModelConfigSchema>;

// In-memory model configurations. isActive reflects configuration here,
// not a live provider health check.
const DEFAULT_MODEL_ID = "gpt-4";
const modelConfigs: Map<string, ModelConfig> = new Map([
  [
    "gpt-4",
    {
      modelId: "gpt-4",
      name: "GPT-4",
      provider: "OpenAI",
      isActive: true,
      priority: 1,
      fallbackModels: ["claude-mythos", "gemini"],
      rateLimits: {
        requestsPerMinute: 100,
        tokensPerDay: 1000000,
      },
    },
  ],
  [
    "grok",
    {
      modelId: "grok",
      name: "Grok",
      provider: "xAI",
      isActive: true,
      priority: 2,
      fallbackModels: ["gpt-4", "claude-mythos"],
      rateLimits: {
        requestsPerMinute: 80,
        tokensPerDay: 800000,
      },
    },
  ],
  [
    "claude-mythos",
    {
      modelId: "claude-mythos",
      name: "Claude Mythos",
      provider: "Anthropic",
      isActive: true,
      priority: 3,
      fallbackModels: ["gpt-4", "grok"],
      rateLimits: {
        requestsPerMinute: 90,
        tokensPerDay: 900000,
      },
    },
  ],
  [
    "perplexity",
    {
      modelId: "perplexity",
      name: "Perplexity",
      provider: "Perplexity AI",
      isActive: true,
      priority: 4,
      fallbackModels: ["gpt-4", "claude-mythos"],
      rateLimits: {
        requestsPerMinute: 120,
        tokensPerDay: 1200000,
      },
    },
  ],
  [
    "gemini",
    {
      modelId: "gemini",
      name: "Gemini",
      provider: "Google",
      isActive: true,
      priority: 5,
      fallbackModels: ["gpt-4", "grok"],
      rateLimits: {
        requestsPerMinute: 110,
        tokensPerDay: 1100000,
      },
    },
  ],
]);

// User model preferences
const userModelPreferences: Map<number, string> = new Map();

export const modelSelectionRouter = router({
  // Get all available models
  getAllModels: publicProcedure.query(async () => {
    // Never expose apiKey fields to clients.
    return Array.from(modelConfigs.values()).map(({ apiKey: _apiKey, ...rest }) => rest);
  }),

  // Get model configuration
  getModelConfig: publicProcedure
    .input(z.object({ modelId: z.string() }))
    .query(async ({ input }) => {
      const config = modelConfigs.get(input.modelId);
      if (!config) {
        throw new Error("Model not found");
      }
      const { apiKey: _apiKey, ...safeConfig } = config;
      return safeConfig;
    }),

  // Get user's selected model
  getUserSelectedModel: protectedProcedure.query(async ({ ctx }) => {
    const stored = userModelPreferences.get(ctx.user.id);
    const selectedModelId = stored && modelConfigs.has(stored) ? stored : DEFAULT_MODEL_ID;
    const config = modelConfigs.get(selectedModelId);
    return {
      userId: ctx.user.id,
      selectedModelId,
      config: config ? (({ apiKey: _apiKey, ...rest }) => rest)(config) : config,
    };
  }),

  // Set user's selected model
  setUserSelectedModel: protectedProcedure
    .input(z.object({ modelId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      if (ctx.user.role !== "admin") {
        throw new Error("Only admins can update model configuration");
      }
      const config = modelConfigs.get(input.modelId);
      if (!config) {
        throw new Error("Model not found");
      }

      userModelPreferences.set(ctx.user.id, input.modelId);

      return {
        success: true,
        userId: ctx.user.id,
        selectedModelId: input.modelId,
        message: `Successfully switched to ${config.name}`,
      };
    }),

  // Get model status and availability
  getModelStatus: publicProcedure
    .input(z.object({ modelId: z.string() }))
    .query(async ({ input }) => {
      const config = modelConfigs.get(input.modelId);
      if (!config) {
        throw new Error("Model not found");
      }

      // No live provider metrics are collected, so report nulls instead
      // of invented uptime/latency numbers.
      return {
        modelId: input.modelId,
        name: config.name,
        provider: config.provider,
        isActive: config.isActive,
        uptime: null,
        responseTime: null,
        successRate: null,
        requestsProcessed: null,
        lastChecked: new Date(),
        note: "Live model metrics are not configured",
      };
    }),

  // Get fallback models for a model
  getFallbackModels: publicProcedure
    .input(z.object({ modelId: z.string() }))
    .query(async ({ input }) => {
      const config = modelConfigs.get(input.modelId);
      if (!config) {
        throw new Error("Model not found");
      }

      return {
        primaryModel: input.modelId,
        fallbackModels: config.fallbackModels.map((id) => {
          const fallbackConfig = modelConfigs.get(id);
          return {
            modelId: id,
            name: fallbackConfig?.name || "Unknown",
            priority: config.fallbackModels.indexOf(id) + 1,
          };
        }),
      };
    }),

  // Route request to best available model
  routeToOptimalModel: protectedProcedure
    .input(
      z.object({
        requestType: z.enum(["fast", "accurate", "balanced"]),
        userPreferredModel: z.string().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      let selectedModelId = input.userPreferredModel || userModelPreferences.get(ctx.user.id) || DEFAULT_MODEL_ID;
      let reason = input.userPreferredModel || userModelPreferences.has(ctx.user.id)
        ? "User preference"
        : "Default model";

      // Check if selected model is available
      const selectedConfig = modelConfigs.get(selectedModelId);
      if (!selectedConfig || !selectedConfig.isActive) {
        selectedModelId = selectedConfig?.fallbackModels[0] || DEFAULT_MODEL_ID;
        reason = "Selected model unavailable; using fallback";
      }

      const config = modelConfigs.get(selectedModelId);

      return {
        selectedModelId,
        config: config ? (({ apiKey: _apiKey, ...rest }) => rest)(config) : config,
        reason,
        timestamp: new Date(),
      };
    }),

  // Update model configuration
  updateModelConfig: protectedProcedure
    .input(
      z.object({
        modelId: z.string(),
        updates: z.object({
          isActive: z.boolean().optional(),
          priority: z.number().optional(),
          rateLimits: z
            .object({
              requestsPerMinute: z.number().optional(),
              tokensPerDay: z.number().optional(),
            })
            .optional(),
        }),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (ctx.user.role !== "admin") {
        throw new Error("Only admins can update model configuration");
      }
      const config = modelConfigs.get(input.modelId);
      if (!config) {
        throw new Error("Model not found");
      }

      const updatedConfig = {
        ...config,
        ...input.updates,
        rateLimits: {
          ...config.rateLimits,
          ...input.updates.rateLimits,
        },
      };

      modelConfigs.set(input.modelId, updatedConfig);

      return {
        success: true,
        modelId: input.modelId,
        updatedConfig,
      };
    }),

  // Get model usage statistics
  getModelUsageStats: protectedProcedure
    .input(z.object({ modelId: z.string(), days: z.number().optional() }))
    .query(async ({ input }) => {
      const days = input.days || 7;
      // No per-model usage metrics are recorded yet; return an empty
      // series instead of random numbers.
      return {
        modelId: input.modelId,
        period: `${days} days`,
        stats: [] as Array<{
          date: string;
          requests: number;
          tokens: number;
          avgLatency: number;
          successRate: number;
          errors: number;
        }>,
        totalRequests: 0,
        totalTokens: 0,
        avgSuccessRate: "0.00",
        note: "Model usage metrics are not configured",
      };
    }),

  // Compare models
  compareModels: publicProcedure
    .input(z.object({ modelIds: z.array(z.string()) }))
    .query(async ({ input }) => {
      const comparison = input.modelIds.map((id) => {
        const config = modelConfigs.get(id);
        return {
          modelId: id,
          name: config?.name || "Unknown",
          provider: config?.provider || "Unknown",
          priority: config?.priority || 999,
          isActive: config?.isActive || false,
          rateLimits: config?.rateLimits || { requestsPerMinute: 0, tokensPerDay: 0 },
        };
      });

      return {
        models: comparison,
        bestForSpeed: comparison.sort((a, b) => a.priority - b.priority)[0],
        bestForCapacity: comparison.sort((a, b) => b.rateLimits.tokensPerDay - a.rateLimits.tokensPerDay)[0],
      };
    }),

  // Get model recommendations
  getModelRecommendations: protectedProcedure
    .input(
      z.object({
        useCase: z.enum(["writing", "coding", "analysis", "creative", "research"]),
      })
    )
    .query(async ({ input }) => {
      const recommendations: Record<string, string[]> = {
        writing: ["claude-mythos", "gpt-4", "perplexity"],
        coding: ["gpt-4", "claude-mythos", "grok"],
        analysis: ["gpt-4", "claude-mythos", "perplexity"],
        creative: ["gpt-4", "claude-mythos", "grok"],
        research: ["perplexity", "gpt-4", "claude-mythos"],
      };

      const recommendedIds = recommendations[input.useCase] || [DEFAULT_MODEL_ID];
      const recommendedModels = recommendedIds
        .map((id) => modelConfigs.get(id))
        .filter((config) => config !== undefined) as ModelConfig[];

      return {
        useCase: input.useCase,
        recommendations: recommendedModels,
        topRecommendation: recommendedModels[0],
      };
    }),
});

export default modelSelectionRouter;
