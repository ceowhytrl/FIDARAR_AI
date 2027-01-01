import { z } from "zod";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc.js";
import { TRPCError } from "@trpc/server";
import { getDb } from "./db.js";
import { users, type User } from "../drizzle/schema.js";
import { eq } from "drizzle-orm";
import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies.js";
import { sdk } from "./_core/sdk.js";
import { isAuthConfigured } from "./_core/env.js";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";

const SALT_ROUNDS = 10;

function publicUser(user: User) {
  const { passwordHash: _passwordHash, ...rest } = user;
  return rest;
}

async function requireAuthDb() {
  if (!isAuthConfigured()) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "Accounts are not configured yet. You can still use the demo chat without signing in.",
    });
  }
  const db = await getDb();
  if (!db) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "Accounts are not configured yet. You can still use the demo chat without signing in.",
    });
  }
  return db;
}

async function setSessionCookie(
  ctx: { req: Parameters<typeof getSessionCookieOptions>[0]; res: { cookie: (name: string, value: string, options: object) => void } },
  user: User,
  rememberMe: boolean
) {
  const maxAge = rememberMe
    ? 30 * 24 * 60 * 60 * 1000
    : 24 * 60 * 60 * 1000;
  const token = await sdk.createSessionToken(user.openId, {
    name: user.name ?? "",
    expiresInMs: maxAge,
  });
  ctx.res.cookie(COOKIE_NAME, token, {
    ...getSessionCookieOptions(ctx.req),
    maxAge,
  });
}

/**
 * Auth Router — email/password accounts for FIDARAR AI.
 * Passwords are bcrypt-hashed; sessions are signed JWT cookies.
 * Without DATABASE_URL + JWT_SECRET, account endpoints return a clear
 * "not configured" message instead of crashing or faking success.
 */
export const authRouter = router({
  me: publicProcedure.query(opts =>
    opts.ctx.user ? publicUser(opts.ctx.user) : null
  ),

  logout: publicProcedure.mutation(({ ctx }) => {
    const cookieOptions = getSessionCookieOptions(ctx.req);
    ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
    return { success: true } as const;
  }),

  login: publicProcedure
    .input(
      z.object({
        email: z.string().email("Invalid email address"),
        password: z.string().min(1, "Password is required"),
        rememberMe: z.boolean().optional().default(false),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = await requireAuthDb();
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.email, input.email.toLowerCase()))
        .limit(1);
      const user = rows[0];

      const passwordMatch =
        user?.passwordHash != null &&
        (await bcrypt.compare(input.password, user.passwordHash));
      if (!user || !passwordMatch) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Invalid email or password",
        });
      }

      await db
        .update(users)
        .set({ lastSignedIn: new Date() })
        .where(eq(users.id, user.id));
      await setSessionCookie(ctx, user, input.rememberMe);

      return { success: true, user: publicUser(user) };
    }),

  signup: publicProcedure
    .input(
      z.object({
        firstName: z.string().min(1, "First name is required"),
        lastName: z.string().min(1, "Last name is required"),
        email: z.string().email("Invalid email address"),
        password: z.string().min(8, "Password must be at least 8 characters"),
        confirmPassword: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (input.password !== input.confirmPassword) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Passwords do not match",
        });
      }
      const db = await requireAuthDb();
      const email = input.email.toLowerCase();

      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      if (existing.length > 0) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "Email already registered",
        });
      }

      const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
      await db.insert(users).values({
        openId: `local_${randomUUID()}`,
        name: `${input.firstName} ${input.lastName}`.trim(),
        email,
        passwordHash,
        loginMethod: "email",
        role: "user",
      });

      const rows = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      const created = rows[0];
      if (!created) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "User creation failed",
        });
      }

      await setSessionCookie(ctx, created, false);
      return { success: true, user: publicUser(created) };
    }),

  checkEmailAvailability: publicProcedure
    .input(z.object({ email: z.string().email() }))
    .query(async ({ input }) => {
      const db = await requireAuthDb();
      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, input.email.toLowerCase()))
        .limit(1);
      return { available: existing.length === 0 };
    }),

  updateProfile: protectedProcedure
    .input(
      z.object({
        name: z.string().optional(),
        email: z.string().email().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = await requireAuthDb();
      await db
        .update(users)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.email !== undefined
            ? { email: input.email.toLowerCase() }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, ctx.user.id));

      const rows = await db
        .select()
        .from(users)
        .where(eq(users.id, ctx.user.id))
        .limit(1);
      if (!rows[0]) {
        throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
      }
      return { success: true, user: publicUser(rows[0]) };
    }),

  changePassword: protectedProcedure
    .input(
      z.object({
        currentPassword: z.string(),
        newPassword: z.string().min(8, "Password must be at least 8 characters"),
        confirmPassword: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (input.newPassword !== input.confirmPassword) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Passwords do not match",
        });
      }
      const db = await requireAuthDb();
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.id, ctx.user.id))
        .limit(1);
      const user = rows[0];
      const currentOk =
        user?.passwordHash != null &&
        (await bcrypt.compare(input.currentPassword, user.passwordHash));
      if (!user || !currentOk) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Current password is incorrect",
        });
      }
      const passwordHash = await bcrypt.hash(input.newPassword, SALT_ROUNDS);
      await db
        .update(users)
        .set({ passwordHash, updatedAt: new Date() })
        .where(eq(users.id, user.id));
      return { success: true };
    }),
});

export type AuthRouter = typeof authRouter;
