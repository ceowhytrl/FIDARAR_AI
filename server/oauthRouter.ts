import { z } from "zod";
import { publicProcedure, router } from "./_core/trpc.js";
import { TRPCError } from "@trpc/server";

/**
 * OAuth Router - Google / GitHub sign-in
 *
 * These providers are NOT configured yet. Previously any code produced a
 * fake "user@gmail.com" account and a session; that is now completely
 * disabled. Every procedure fails honestly until a real OAuth flow
 * (client id/secret, code exchange, provider userinfo, session issuing)
 * is implemented.
 */

function notConfigured(provider: string): TRPCError {
  return new TRPCError({
    code: "PRECONDITION_FAILED",
    message: `${provider} sign-in is not configured yet`,
  });
}

export const oauthRouter = router({
  googleCallback: publicProcedure
    .input(
      z.object({
        code: z.string(),
        state: z.string().optional(),
      })
    )
    .mutation(async () => {
      throw notConfigured("Google");
    }),

  githubCallback: publicProcedure
    .input(
      z.object({
        code: z.string(),
        state: z.string().optional(),
      })
    )
    .mutation(async () => {
      throw notConfigured("GitHub");
    }),

  /**
   * OAuth URLs are only meaningful once the providers are configured;
   * return nulls with configured=false instead of URLs with empty
   * client ids.
   */
  getOAuthUrls: publicProcedure.query(() => {
    return {
      google: null as string | null,
      github: null as string | null,
      configured: false,
    };
  }),

  linkOAuthAccount: publicProcedure
    .input(
      z.object({
        provider: z.enum(["google", "github"]),
        code: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      throw notConfigured(input.provider === "google" ? "Google" : "GitHub");
    }),

  disconnectOAuthAccount: publicProcedure
    .input(z.object({ provider: z.enum(["google", "github"]) }))
    .mutation(async ({ input }) => {
      throw notConfigured(input.provider === "google" ? "Google" : "GitHub");
    }),
});

export type OAuthRouter = typeof oauthRouter;
