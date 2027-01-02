import type { Express, Request, Response } from "express";
import { z } from "zod";
import {
  demoReply,
  getPublicModelVariants,
  isAiConfigured,
  isModelVariantId,
  streamLLM,
} from "./_core/llm.js";
import { sdk } from "./_core/sdk.js";
import { isAdminRequest } from "./adminPanel.js";
import {
  featureOffMessage,
  getPlatformSettings,
  maintenanceMessage,
  recordUsage,
} from "./platformState.js";
import { checkRateLimit } from "./routers/featureGuard.js";
import { fidararSystemPrompt } from "./fidararPrompt.js";
import {
  appendSources,
  formatSearchContext,
  searchWeb,
  shouldSearchWeb,
  type WebSearchResult,
} from "./webSearch.js";
import { dateTimeAnswer } from "./dateAnswer.js";
import {
  addMessage,
  getConversationById,
  getConversationMessages,
} from "./db.js";

/**
 * POST /api/chat/stream — Server-Sent Events chat streaming.
 *
 * Guest mode (homepage / ChatHome): body { message, history }.
 * Saved mode (/chat/:id): body { message, conversationId, personality,
 * regenerate? } with the normal auth cookie; ownership is checked and
 * both messages are saved, exactly like chat.sendMessage.
 *
 * Events (one JSON object per SSE data frame):
 *   { type: "searching" }          web search started (factual question)
 *   { type: "delta", text }        token chunk
 *   { type: "done", mode }         mode: "live" | "demo"
 *   { type: "error", message }     friendly bilingual message, no raw detail
 */


const bodySchema = z.object({
  message: z.string().min(1).max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(4000),
      })
    )
    .max(20)
    .optional(),
  conversationId: z.number().int().positive().optional(),
  personality: z.string().max(50).optional(),
  regenerate: z.boolean().optional(),
  variant: z.string().max(50).optional(),
});

function friendlyError(message: string): string {
  return /[\u0980-\u09FF]/.test(message)
    ? "দুঃখিত, AI এখন উত্তর দিতে পারছে না। আবার চেষ্টা করো — তোমার বার্তা হারায়নি।"
    : "Sorry, the AI cannot answer right now. Please try again — your message is not lost.";
}

export function registerChatStream(app: Express) {
  app.post("/api/chat/stream", async (req: Request, res: Response) => {
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Invalid chat request.",
        code: "BAD_REQUEST",
      });
    }
    const { message, history, conversationId, personality, regenerate, variant } =
      parsed.data;
    const variantId = isModelVariantId(variant) ? variant : undefined;
    const language: "en" | "bn" = /[\u0980-\u09FF]/.test(message)
      ? "bn"
      : "en";
    const platform = getPlatformSettings();
    const adminBypass = isAdminRequest(req);
    const gate = (text: string) => {
      res.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
      });
      res.end(`data: ${JSON.stringify({ type: "error", message: text })}\n\n`);
    };
    if (platform.maintenance && !adminBypass) {
      recordUsage("chat", "failure");
      return gate(maintenanceMessage(language));
    }
    if (!conversationId && !platform.features.guestChat && !adminBypass) {
      recordUsage("chat", "failure");
      return gate(featureOffMessage(language));
    }
    if (!conversationId && !adminBypass) {
      const ip =
        (req.headers["x-forwarded-for"] as string | undefined)
          ?.split(",")[0]
          ?.trim() ||
        req.ip ||
        "unknown";
      if (
        !checkRateLimit(
          `guest-chat:${ip}`,
          platform.guestRateLimitPer10Min,
          10 * 60 * 1000
        )
      ) {
        recordUsage("chat", "failure");
        return gate(
          language === "bn"
            ? "অনেকগুলো বার্তা পাঠানো হয়েছে। একটু পরে আবার চেষ্টা করো।"
            : "Many messages sent. Please wait a little and try again."
        );
      }
    }
    const chatStartedAt = Date.now();

    // Saved-conversation mode requires the signed-in owner.
    let savedHistory: Array<{ role: "user" | "assistant"; content: string }> | null =
      null;
    if (conversationId) {
      let user = null;
      try {
        user = await sdk.authenticateRequest(req);
      } catch {
        user = null;
      }
      const conversation = user
        ? await getConversationById(conversationId).catch(() => null)
        : null;
      if (!user || !conversation || conversation.userId !== user.id) {
        return res.status(404).json({
          error: "Conversation not found.",
          code: "NOT_FOUND",
        });
      }
      if (!regenerate) {
        await addMessage(conversationId, "user", message);
      }
      const rows = await getConversationMessages(conversationId);
      savedHistory = rows
        .filter(
          (row): row is typeof row & { role: "user" | "assistant" } =>
            row.role === "user" || row.role === "assistant"
        )
        .slice(-20)
        .map(row => ({ role: row.role, content: row.content }));
      // On regenerate the last assistant reply is being replaced.
      if (
        regenerate &&
        savedHistory.length > 0 &&
        savedHistory[savedHistory.length - 1].role === "assistant"
      ) {
        savedHistory = savedHistory.slice(0, -1);
      }
    }

    res.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    });
    const send = (event: Record<string, unknown>) => {
      if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    const abort = new AbortController();
    // res close = client really disconnected. (req close fires as
    // soon as the request body is read, which would abort searches.)
    res.on("close", () => {
      if (!res.writableEnded) abort.abort();
    });

    let fullText = "";
    try {
      // Today's date / day / time: answered by the server clock,
      // never the model (it guesses wrong years) and never search.
      const deterministic = dateTimeAnswer(message);
      if (deterministic) {
        fullText = deterministic;
        for (const chunk of fullText.match(/[\s\S]{1,24}/g) ?? []) {
          if (abort.signal.aborted) break;
          send({ type: "delta", text: chunk });
        }
        recordUsage("chat", "success", Date.now() - chatStartedAt);
        send({ type: "done", mode: "live" });
      } else {
      const variantState = variantId
        ? getPublicModelVariants().find(v => v.id === variantId)?.state
        : undefined;
      if (variantState === "coming-soon" || variantState === "unavailable") {
        recordUsage("chat", "failure", Date.now() - chatStartedAt);
        send({
          type: "error",
          message: /[\u0980-\u09FF]/.test(message)
            ? "এই FIDARAR মডেল এখন পাওয়া যাচ্ছে না। অন্য মডেল বেছে আবার চেষ্টা করো — তোমার বার্তা হারায়নি।"
            : "This FIDARAR model is not available right now. Choose another model and try again — your message is not lost.",
        });
      } else if (!isAiConfigured()) {
        fullText = demoReply(message);
        // Even in demo mode, factual questions get real source links.
        if (platform.features.webSearch && shouldSearchWeb(message)) {
          send({ type: "searching" });
          const searchStartedAt = Date.now();
          const outcome = await searchWeb(message, language).catch(() => null);
          recordUsage(
            "webSearch",
            outcome && outcome.results.length > 0 ? "success" : "failure",
            Date.now() - searchStartedAt
          );
          if (outcome) {
            fullText = appendSources(fullText, outcome.results, language);
          }
        }
        // Chunk the demo reply so the UI streams the same way.
        for (const chunk of fullText.match(/[\s\S]{1,24}/g) ?? []) {
          if (abort.signal.aborted) break;
          send({ type: "delta", text: chunk });
        }
        recordUsage("chat", "success", Date.now() - chatStartedAt);
        send({ type: "done", mode: "demo" });
      } else {
        const llmHistory = savedHistory
          ? savedHistory
          : [...(history ?? []), { role: "user" as const, content: message }];
        // Web-search grounding for factual / current questions.
        let searchContext = "";
        let searchResults: WebSearchResult[] = [];
        if (platform.features.webSearch && shouldSearchWeb(message)) {
          send({ type: "searching" });
          const searchStartedAt = Date.now();
          const outcome = await searchWeb(message, language).catch(
            () => null
          );
          recordUsage(
            "webSearch",
            outcome && outcome.results.length > 0 ? "success" : "failure",
            Date.now() - searchStartedAt
          );
          if (outcome) {
            searchResults = outcome.results;
            searchContext = formatSearchContext(outcome.results, language);
          }
        }
        // Hold back the tail while streaming: if the model writes
        // its own সূত্র/Sources block anyway, it must not reach the
        // user — the server appends the real sources at the end.
        let flushed = 0;
        const flushSafe = () => {
          const marker = fullText.search(/\n\s*(সূত্র|Sources?)\s*:/i);
          const limit =
            marker >= 0
              ? marker
              : Math.max(flushed, fullText.length - 24);
          if (limit > flushed) {
            send({ type: "delta", text: fullText.slice(flushed, limit) });
            flushed = limit;
          }
        };
        for await (const delta of streamLLM(
          {
            messages: [
              {
                role: "system",
                content: fidararSystemPrompt(personality),
              },
              ...(searchContext
                ? [{ role: "system" as const, content: searchContext }]
                : []),
              ...llmHistory,
            ],
            variant: variantId,
          },
          abort.signal
        )) {
          fullText += delta;
          flushSafe();
        }
        if (!abort.signal.aborted) {
          fullText = appendSources(fullText, searchResults, language);
          if (fullText.length > flushed) {
            send({ type: "delta", text: fullText.slice(flushed) });
          }
        }
        recordUsage("chat", "success", Date.now() - chatStartedAt);
        send({ type: "done", mode: "live" });
      }
      }
      if (conversationId && fullText && !abort.signal.aborted) {
        await addMessage(conversationId, "assistant", fullText).catch(
          error => console.error("[AI] Could not save streamed reply:", error)
        );
      }
    } catch (error) {
      if (!abort.signal.aborted) {
        recordUsage("chat", "failure", Date.now() - chatStartedAt);
        console.error("[AI] Stream failed:", error);
        send({ type: "error", message: friendlyError(message) });
      }
    } finally {
      if (!res.writableEnded) res.end();
    }
  });
}
