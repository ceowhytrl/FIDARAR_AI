/**
 * 2FA tRPC Router
 * Handles Two-Factor Authentication setup and verification
 */

import { router, protectedProcedure } from "./_core/trpc.js";
import { z } from "zod";
import { getDb } from "./db.js";
import { user2FASettings, twoFAAttempts } from "../drizzle/schema.js";
import { eq, desc } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import {
  generateTOTPSecret,
  verifyTOTPCode,
  verifyBackupCode,
  encryptBackupCodes,
  decryptBackupCodes,
} from "./twoFAService.js";

async function requireDb() {
  const db = await getDb();
  if (!db) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Database is not configured",
    });
  }
  return db;
}

export const twoFARouter = router({
  /**
   * Get current 2FA settings
   */
  getSettings: protectedProcedure.query(async ({ ctx }) => {
    const db = await requireDb();
    try {
      const settings = await db.query.user2FASettings.findFirst({
        where: eq(user2FASettings.userId, ctx.user.id),
      });

      return {
        isEnabled: settings?.isEnabled || false,
        method: settings?.method || "totp",
        verifiedAt: settings?.verifiedAt,
      };
    } catch (error) {
      console.error("Error getting 2FA settings:", error);
      if (error instanceof TRPCError) throw error;
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "2FA operation failed. Please try again." });
    }
  }),

  /**
   * Generate TOTP secret for 2FA setup
   */
  generateSecret: protectedProcedure.query(async ({ ctx }) => {
    try {
      const secret = await generateTOTPSecret(ctx.user.email || "user@example.com");

      return {
        secret: secret.secret,
        qrCode: secret.qrCode,
        backupCodes: secret.backupCodes,
      };
    } catch (error) {
      console.error("Error generating TOTP secret:", error);
      if (error instanceof TRPCError) throw error;
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "2FA operation failed. Please try again." });
    }
  }),

  /**
   * Setup 2FA with TOTP code verification
   */
  setupTOTP: protectedProcedure
    .input(
      z.object({
        secret: z.string().min(16).max(128),
        code: z.string().regex(/^\d{6}$/),
        backupCodes: z.array(z.string().min(6).max(32)).max(20),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      try {
        // Verify the TOTP code
        const verification = verifyTOTPCode(input.secret, input.code);

        if (!verification.isValid) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid 2FA code" });
        }

        // Encrypt backup codes
        const encryptedBackupCodes = encryptBackupCodes(input.backupCodes);

        // Save 2FA settings
        await db
          .insert(user2FASettings)
          .values({
            userId: ctx.user.id,
            isEnabled: true,
            method: "totp",
            secret: input.secret,
            backupCodes: JSON.parse(encryptedBackupCodes),
            verifiedAt: new Date(),
          })
          .onDuplicateKeyUpdate({
            set: {
              isEnabled: true,
              method: "totp",
              secret: input.secret,
              backupCodes: JSON.parse(encryptedBackupCodes),
              verifiedAt: new Date(),
            },
          });

        return {
          success: true,
          message: "2FA setup successful",
        };
      } catch (error) {
        console.error("Error setting up 2FA:", error);
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "2FA operation failed. Please try again." });
      }
    }),

  /**
   * Verify 2FA code during login
   */
  verifyCode: protectedProcedure
    .input(
      z.object({
        code: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      try {
        const settings = await db.query.user2FASettings.findFirst({
          where: eq(user2FASettings.userId, ctx.user.id),
        });

        if (!settings || !settings.isEnabled) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "2FA not enabled" });
        }

        if (settings.method === "totp" && settings.secret) {
          const verification = verifyTOTPCode(settings.secret, input.code);

          if (!verification.isValid) {
            // Log failed attempt
            await db.insert(twoFAAttempts).values({
              userId: ctx.user.id,
              method: "totp",
              code: "******", // never store the attempted code itself
              isValid: false,
              ipAddress: ctx.req.ip,
              userAgent: ctx.req.headers["user-agent"],
            });

            throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid 2FA code" });
          }

          // Log successful attempt
          await db.insert(twoFAAttempts).values({
            userId: ctx.user.id,
            method: "totp",
            code: "******", // never store the attempted code itself
            isValid: true,
            ipAddress: ctx.req.ip,
            userAgent: ctx.req.headers["user-agent"],
          });

          return {
            success: true,
            message: "2FA verification successful",
          };
        }

        throw new TRPCError({ code: "BAD_REQUEST", message: "Unsupported 2FA method" });
      } catch (error) {
        console.error("Error verifying 2FA code:", error);
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "2FA operation failed. Please try again." });
      }
    }),

  /**
   * Verify using backup code
   */
  verifyBackupCode: protectedProcedure
    .input(
      z.object({
        code: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      try {
        const settings = await db.query.user2FASettings.findFirst({
          where: eq(user2FASettings.userId, ctx.user.id),
        });

        if (!settings || !settings.isEnabled) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "2FA not enabled" });
        }

        const backupCodes = decryptBackupCodes(JSON.stringify(settings.backupCodes));
        const result = verifyBackupCode(backupCodes, input.code);

        if (!result.isValid) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid backup code" });
        }

        // Update backup codes
        await db
          .update(user2FASettings)
          .set({
            backupCodes: result.remainingCodes,
          })
          .where(eq(user2FASettings.userId, ctx.user.id));

        return {
          success: true,
          message: "Backup code verified successfully",
          remainingCodes: result.remainingCodes.length,
        };
      } catch (error) {
        console.error("Error verifying backup code:", error);
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "2FA operation failed. Please try again." });
      }
    }),

  /**
   * Disable 2FA
   */
  disable: protectedProcedure
    .input(z.object({ code: z.string().optional() }).optional())
    .mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    try {
      const settings = await db.query.user2FASettings.findFirst({
        where: eq(user2FASettings.userId, ctx.user.id),
      });
      if (settings?.isEnabled) {
        // Disabling 2FA requires proving possession of a current code,
        // so a hijacked session alone cannot turn it off.
        const code = input?.code;
        const totpOk =
          !!code && !!settings.secret && verifyTOTPCode(settings.secret, code).isValid;
        const backupOk =
          !!code &&
          verifyBackupCode(
            decryptBackupCodes(JSON.stringify(settings.backupCodes ?? [])),
            code
          ).isValid;
        if (!totpOk && !backupOk) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "A valid 2FA code is required to disable 2FA",
          });
        }
      }
      await db
        .update(user2FASettings)
        .set({
          isEnabled: false,
        })
        .where(eq(user2FASettings.userId, ctx.user.id));

      return {
        success: true,
        message: "2FA disabled successfully",
      };
    } catch (error) {
      console.error("Error disabling 2FA:", error);
      if (error instanceof TRPCError) throw error;
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "2FA operation failed. Please try again." });
    }
  }),

  /**
   * Get 2FA attempt history
   */
  getAttemptHistory: protectedProcedure.query(async ({ ctx }) => {
    const db = await requireDb();
    try {
      const attempts = await db.query.twoFAAttempts.findMany({
        where: eq(twoFAAttempts.userId, ctx.user.id),
        limit: 50,
        orderBy: desc(twoFAAttempts.attemptedAt),
      });

      // Never return attempted code values to the client.
      return attempts.map(({ code: _code, ...rest }) => rest);
    } catch (error) {
      console.error("Error getting 2FA attempt history:", error);
      if (error instanceof TRPCError) throw error;
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "2FA operation failed. Please try again." });
    }
  }),
});
