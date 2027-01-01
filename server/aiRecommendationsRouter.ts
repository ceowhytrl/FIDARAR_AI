/**
 * tRPC Router for AI Recommendations
 * Exposes AI-powered optimization recommendations via tRPC
 */

import { router, adminProcedure } from './_core/trpc.js';
import { getAIRecommendationService } from './aiRecommendations.js';
import { z } from 'zod';

export const aiRecommendationsRouter = router({
  // Generate recommendations (admin only)
  generateRecommendations: adminProcedure
    .input(
      z.object({
        totalUsers: z.number(),
        activeUsers: z.number(),
        avgEngagement: z.number(),
        churnRate: z.number(),
        topActivities: z.array(z.object({ name: z.string(), count: z.number() })),
        userSegments: z.array(z.object({ name: z.string(), size: z.number(), engagement: z.number() })),
      })
    )
    .mutation(async ({ input }) => {
      const service = getAIRecommendationService();
      const recommendations = await service.generateRecommendations({
        totalUsers: input.totalUsers,
        activeUsers: input.activeUsers,
        avgEngagement: input.avgEngagement,
        churnRate: input.churnRate,
        topActivities: input.topActivities,
        userSegments: input.userSegments,
        reportMetrics: {},
      });

      return recommendations;
    }),

  // Get all recommendations (admin only)
  getAllRecommendations: adminProcedure.query(async () => {
    const service = getAIRecommendationService();
    return service.getAllRecommendations();
  }),

  // Get pending recommendations (admin only)
  getPendingRecommendations: adminProcedure.query(async () => {
    const service = getAIRecommendationService();
    return service.getPendingRecommendations();
  }),

  // Get high-priority recommendations (admin only)
  getHighPriorityRecommendations: adminProcedure.query(async () => {
    const service = getAIRecommendationService();
    return service.getHighPriorityRecommendations();
  }),

  // Get report scheduling suggestions (admin only)
  getReportSchedulingSuggestions: adminProcedure
    .input(
      z.object({
        totalUsers: z.number(),
        activeUsers: z.number(),
        avgEngagement: z.number(),
        churnRate: z.number(),
        topActivities: z.array(z.object({ name: z.string(), count: z.number() })),
        userSegments: z.array(z.object({ name: z.string(), size: z.number(), engagement: z.number() })),
      })
    )
    .query(async ({ input }) => {
      const service = getAIRecommendationService();
      const suggestions = await service.getReportSchedulingSuggestions({
        totalUsers: input.totalUsers,
        activeUsers: input.activeUsers,
        avgEngagement: input.avgEngagement,
        churnRate: input.churnRate,
        topActivities: input.topActivities,
        userSegments: input.userSegments,
        reportMetrics: {},
      });

      return { suggestions };
    }),

  // Get segment optimization suggestions (admin only)
  getSegmentOptimizationSuggestions: adminProcedure
    .input(
      z.object({
        totalUsers: z.number(),
        activeUsers: z.number(),
        avgEngagement: z.number(),
        churnRate: z.number(),
        topActivities: z.array(z.object({ name: z.string(), count: z.number() })),
        userSegments: z.array(z.object({ name: z.string(), size: z.number(), engagement: z.number() })),
      })
    )
    .query(async ({ input }) => {
      const service = getAIRecommendationService();
      const suggestions = await service.getSegmentOptimizationSuggestions({
        totalUsers: input.totalUsers,
        activeUsers: input.activeUsers,
        avgEngagement: input.avgEngagement,
        churnRate: input.churnRate,
        topActivities: input.topActivities,
        userSegments: input.userSegments,
        reportMetrics: {},
      });

      return { suggestions };
    }),

  // Get engagement optimization suggestions (admin only)
  getEngagementOptimizationSuggestions: adminProcedure
    .input(
      z.object({
        totalUsers: z.number(),
        activeUsers: z.number(),
        avgEngagement: z.number(),
        churnRate: z.number(),
        topActivities: z.array(z.object({ name: z.string(), count: z.number() })),
        userSegments: z.array(z.object({ name: z.string(), size: z.number(), engagement: z.number() })),
      })
    )
    .query(async ({ input }) => {
      const service = getAIRecommendationService();
      const suggestions = await service.getEngagementOptimizationSuggestions({
        totalUsers: input.totalUsers,
        activeUsers: input.activeUsers,
        avgEngagement: input.avgEngagement,
        churnRate: input.churnRate,
        topActivities: input.topActivities,
        userSegments: input.userSegments,
        reportMetrics: {},
      });

      return { suggestions };
    }),

  // Get quota optimization suggestions (admin only)
  getQuotaOptimizationSuggestions: adminProcedure
    .input(
      z.object({
        totalUsers: z.number(),
        activeUsers: z.number(),
        avgEngagement: z.number(),
        churnRate: z.number(),
        topActivities: z.array(z.object({ name: z.string(), count: z.number() })),
        userSegments: z.array(z.object({ name: z.string(), size: z.number(), engagement: z.number() })),
      })
    )
    .query(async ({ input }) => {
      const service = getAIRecommendationService();
      const suggestions = await service.getQuotaOptimizationSuggestions({
        totalUsers: input.totalUsers,
        activeUsers: input.activeUsers,
        avgEngagement: input.avgEngagement,
        churnRate: input.churnRate,
        topActivities: input.topActivities,
        userSegments: input.userSegments,
        reportMetrics: {},
      });

      return { suggestions };
    }),

  // Mark recommendation as implemented (admin only)
  markAsImplemented: adminProcedure
    .input(z.object({ recommendationId: z.string() }))
    .mutation(async ({ input }) => {
      const service = getAIRecommendationService();
      service.markAsImplemented(input.recommendationId);
      return { success: true };
    }),

  // Get analysis history (admin only)
  getAnalysisHistory: adminProcedure.query(async () => {
    const service = getAIRecommendationService();
    return service.getAnalysisHistory();
  }),
});
