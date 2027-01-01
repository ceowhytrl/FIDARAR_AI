import { z } from "zod";
import { publicProcedure, router } from "./_core/trpc.js";
import { TRPCError } from "@trpc/server";

/**
 * Password Reset Router
 *
 * Password reset is NOT available yet, and this router says so honestly
 * instead of pretending an email was sent. The schema currently has no
 * reset-token table and no password column on users, so even with SMTP
 * configured there is nothing real to reset. To enable this properly:
 *   1. Add a password-reset token table (hashed token + expiry) and a
 *      password hash column (schema/migration change).
 *   2. Configure SMTP (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD,
 *      SMTP_FROM) and send the reset link with nodemailer.
 * Until then every procedure fails with a clear message, so the UI
 * shows the truth instead of "check your email".
 */

const NOT_AVAILABLE_MESSAGE =
  "Password reset is not available yet. Please contact support to recover your account.";

function notAvailable(): TRPCError {
  return new TRPCError({
    code: "PRECONDITION_FAILED",
    message: NOT_AVAILABLE_MESSAGE,
  });
}

export const passwordResetRouter = router({
  requestReset: publicProcedure
    .input(z.object({ email: z.string().email() }))
    .mutation(async () => {
      throw notAvailable();
    }),

  verifyToken: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async () => {
      return { valid: false, email: null as string | null, message: NOT_AVAILABLE_MESSAGE };
    }),

  resetPassword: publicProcedure
    .input(
      z.object({
        token: z.string(),
        newPassword: z.string().min(8, "Password must be at least 8 characters"),
        confirmPassword: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      if (input.newPassword !== input.confirmPassword) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Passwords do not match",
        });
      }
      throw notAvailable();
    }),

  verifyEmail: publicProcedure
    .input(z.object({ token: z.string() }))
    .mutation(async () => {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Email verification is not available yet.",
      });
    }),

  resendVerificationEmail: publicProcedure
    .input(z.object({ email: z.string().email() }))
    .mutation(async () => {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Email verification is not available yet.",
      });
    }),
});

export type PasswordResetRouter = typeof passwordResetRouter;
