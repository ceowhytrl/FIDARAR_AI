import express, { type Request, type Response } from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import multer from "multer";
import { appRouter } from "../routers.js";
import { createContext } from "./context.js";
import { registerOAuthRoutes } from "./oauth.js";
import { handleSSLCommerzWebhook } from "../sslcommerzWebhook.js";
import webhookRouter from "../webhookEndpoints.js";
import { registerChatStream } from "../chatStream.js";
import { registerAdminPanel } from "../adminPanel.js";
import { getPublicPlatformStatus } from "../platformState.js";
import { ENV } from "./env.js";

/**
 * The FIDARAR AI API app, shared by:
 *  - api/index.ts        (Vercel serverless function)
 *  - server/_core/index.ts (long-running server: Render / local)
 * Static files, WebSocket and cron live only in the long-running server.
 */
export function createApiApp() {
  const app = express();
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ limit: "10mb", extended: true }));

  // Health first — must never be swallowed by the SPA fallback.
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "fidarar-ai",
      environment: process.env.NODE_ENV ?? "production",
      timestamp: new Date().toISOString(),
    });
  });

  // Public platform status for the announcement/maintenance banner.
  // Provider-free by design: no provider names ever leave via here.
  app.get("/api/platform/status", (_req, res) => {
    res.json(getPublicPlatformStatus());
  });

  // Legacy OAuth portal callback, only when explicitly configured.
  if (ENV.oAuthServerUrl) {
    registerOAuthRoutes(app);
  }

  app.post(
    "/api/sslcommerz/webhook",
    express.raw({ type: "application/json" }),
    async (req, res) => {
      if (Buffer.isBuffer(req.body)) {
        try {
          req.body = JSON.parse(req.body.toString());
        } catch {
          console.error("[Webhook] Failed to parse body");
        }
      }
      await handleSSLCommerzWebhook(req, res);
    }
  );

  app.use("/api/webhooks", webhookRouter);

  // Streaming chat (SSE) for guest + saved conversations.
  registerChatStream(app);

  // Admin Panel API (separate from user chat; password + signed cookie).
  registerAdminPanel(app);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 4 * 1024 * 1024 },
  });
  app.post(
    "/api/transcribe",
    upload.single("audio"),
    async (req: Request, res: Response) => {
      if (!ENV.forgeApiKey) {
        return res.status(501).json({
          error: "Voice transcription is not configured yet.",
          code: "NOT_CONFIGURED",
        });
      }
      try {
        if (!req.file) {
          return res.status(400).json({ error: "No audio file provided" });
        }
        const { storagePut } = await import("../storage.js");
        const { transcribeAudio } = await import("./voiceTranscription.js");
        const { url } = await storagePut(
          `audio/${Date.now()}-${Math.random().toString(36).slice(2, 11)}.wav`,
          req.file.buffer,
          "audio/wav"
        );
        const result: unknown = await transcribeAudio({
          audioUrl: url,
          language: "bn",
        });
        const text =
          result && typeof result === "object" && "text" in result
            ? String((result as { text?: unknown }).text ?? "")
            : "";
        return res.json({ text });
      } catch (error) {
        console.error("Transcription error:", error);
        return res
          .status(500)
          .json({ error: "Failed to transcribe audio" });
      }
    }
  );

  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API route not found", code: "NOT_FOUND" });
  });

  app.use(
    (error: unknown, _req: Request, res: Response, _next: unknown) => {
      console.error("[API] Unhandled request error", error);
      if (res.headersSent) return;
      res.status(500).json({
        error: "FIDARAR AI API request failed.",
        code: "INTERNAL_API_ERROR",
      });
    }
  );

  return app;
}
