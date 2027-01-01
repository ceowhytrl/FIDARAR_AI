/**
 * tRPC Router for User Segmentation
 * Exposes user segmentation functionality via tRPC endpoints
 */

import { router, adminProcedure, protectedProcedure } from './_core/trpc.js';
import { userSegmentationService } from './userSegmentation.js';
import { z } from 'zod';

export const segmentationRouter = router({
  // Get all segments
  getAllSegments: adminProcedure.query(async () => {
    return userSegmentationService.getAllSegments();
  }),

  // Get specific segment
  getSegment: adminProcedure
    .input(z.object({ segmentId: z.string() }))
    .query(async ({ input }) => {
      return userSegmentationService.getSegment(input.segmentId);
    }),

  // Get user segments
  getUserSegments: protectedProcedure.query(async ({ ctx }) => {
    return userSegmentationService.getUserSegments(ctx.user.id);
  }),

  // Get segment users (admin only)
  getSegmentUsers: adminProcedure
    .input(z.object({ segmentId: z.string() }))
    .query(async ({ input }) => {
      return userSegmentationService.getSegmentUsers(input.segmentId);
    }),

  // Create custom segment (admin only)
  createSegment: adminProcedure
    .input(
      z.object({
        name: z.string(),
        description: z.string(),
        criteria: z.record(z.string(), z.any()),
      })
    )
    .mutation(async ({ input }) => {
      return userSegmentationService.createCustomSegment(input.name, input.description, input.criteria);
    }),

  // Update segment (admin only)
  updateSegment: adminProcedure
    .input(
      z.object({
        segmentId: z.string(),
        updates: z.record(z.string(), z.any()),
      })
    )
    .mutation(async ({ input }) => {
      return userSegmentationService.updateSegment(input.segmentId, input.updates);
    }),

  // Delete segment (admin only)
  deleteSegment: adminProcedure
    .input(z.object({ segmentId: z.string() }))
    .mutation(async ({ input }) => {
      return userSegmentationService.deleteSegment(input.segmentId);
    }),

  // Get segment statistics
  getSegmentStats: adminProcedure
    .input(z.object({ segmentId: z.string() }))
    .query(async ({ input }) => {
      return userSegmentationService.getSegmentStats(input.segmentId);
    }),

  // Compare segments
  compareSegments: adminProcedure
    .input(z.object({ segmentIds: z.array(z.string()) }))
    .query(async ({ input }) => {
      return userSegmentationService.getSegmentComparison(input.segmentIds);
    }),

  // Bulk assign users to segment (admin only)
  bulkAssignUsers: adminProcedure
    .input(
      z.object({
        userIds: z.array(z.number()),
        segmentId: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      const count = userSegmentationService.bulkAssignUsers(input.userIds, input.segmentId);
      return { assigned: count };
    }),
});
