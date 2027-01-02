import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc.js";
import { invokeLLM, isAiConfigured } from "../_core/llm.js";
import { answerText, guardFeature } from "./featureGuard.js";
import { deductForOperation, isCreditsConfigured } from "../creditSystem.js";
import { recordUsage } from "../platformState.js";

/**
 * Website Builder (restored feature, rebuilt without Manus).
 *
 * The visitor describes a site; FIDARAR AI generates one complete,
 * self-contained HTML file (inline CSS/JS, no external resources).
 * The client previews it in a sandboxed iframe (scripts cannot reach
 * the parent page), shows the code, and offers copy + .html download.
 * Works for guests; signed-in users pay the website-create credit
 * cost when credits are configured. No AI key -> honest
 * not-configured result, never a fake generated site.
 */

const MAX_HTML_CHARS = 200_000;

/** Pull a single HTML document out of a model reply (fences tolerated). */
export function extractHtml(raw: string): string | null {
  let text = raw.trim();
  const fenced = text.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if (fenced) text = fenced[1].trim();
  const start = text.search(/<!doctype html|<html[\s>]/i);
  if (start === -1) return null;
  text = text.slice(start);
  const end = text.toLowerCase().lastIndexOf("</html>");
  if (end !== -1) text = text.slice(0, end + "</html>".length);
  if (text.length < 80 || text.length > MAX_HTML_CHARS) return null;
  return text;
}

export const websiteBuilderRouter = router({
  status: publicProcedure.query(() => ({
    configured: isAiConfigured(),
    creditsConfigured: isCreditsConfigured(),
    creditCost: 20,
  })),

  generate: publicProcedure
    .input(
      z.object({
        prompt: z.string().trim().min(3).max(2000),
        language: z.enum(["en", "bn"]).default("en"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      guardFeature(ctx, "website-builder", 5, 10 * 60 * 1000, input.language);

      if (!isAiConfigured()) {
        return {
          mode: "not-configured" as const,
          html: null,
          message:
            input.language === "bn"
              ? "ওয়েবসাইট বিল্ডার এখনো চালু হয়নি — সার্ভারে AI কী বসানো হয়নি। কী বসালেই এখানে আসল ওয়েবসাইট তৈরি হবে।"
              : "The Website Builder is not switched on yet — no AI key is set on the server. Once a key is added, real websites will be generated here.",
        };
      }

      // Signed-in users pay credits when the credit system is live.
      // Guests are bounded by the rate guard above.
      if (ctx.user && isCreditsConfigured()) {
        const charge = await deductForOperation(ctx.user.id, "website-create");
        if (charge && !charge.success) {
          return {
            mode: "not-enough-credits" as const,
            html: null,
            message:
              input.language === "bn"
                ? `আজকের ক্রেডিট শেষ (বাকি ${charge.balance})। কাল আবার ক্রেডিট পাবে, অথবা প্ল্যান আপগ্রেড করো।`
                : `Out of credits for today (${charge.balance} left). Credits refill tomorrow, or upgrade your plan.`,
          };
        }
      }

      let raw = "";
      const startedAt = Date.now();
      try {
        const result = await invokeLLM({
          messages: [
            {
              role: "system",
              content: [
                "You are the FIDARAR AI Website Builder by WHYTRL.",
                "Reply with ONE complete, self-contained HTML file only — no explanation, no markdown fences.",
                "Inline all CSS in a <style> tag and any JavaScript in a <script> tag. No external images, fonts, CDNs or links to files; use CSS shapes/gradients/emoji-free inline SVG for visuals.",
                "Make it beautiful, responsive (mobile first), with a clear hero, sections, and a footer that says 'Made with FIDARAR AI by WHYTRL'.",
                "Keep the whole file compact (under about 7 KB) so it fits one answer.",
                "Default audience is Bangladesh: use Bangladeshi context, places and prices in taka (\u09F3) unless the user asks for another country or currency. Never use Indian rupees (\u20B9) by default.",
                input.language === "bn"
                  ? "Write the website's visible text in Bangla."
                  : "Write the website's visible text in English.",
              ].join(" "),
            },
            { role: "user", content: input.prompt },
          ],
        });
        raw = answerText(result);
      } catch (error) {
        recordUsage("websiteBuilder", "failure", Date.now() - startedAt);
        console.error("[WebsiteBuilder] generation failed:", error);
        return {
          mode: "error" as const,
          html: null,
          message:
            input.language === "bn"
              ? "দুঃখিত, AI এখন ওয়েবসাইট তৈরি করতে পারছে না। একটু পরে আবার চেষ্টা করো।"
              : "Sorry, the AI cannot build the website right now. Please try again in a moment.",
        };
      }

      const html = extractHtml(raw);
      if (!html) {
        return {
          mode: "error" as const,
          html: null,
          message:
            input.language === "bn"
              ? "AI-এর উত্তর থেকে সম্পূর্ণ ওয়েবসাইট পাওয়া যায়নি। বর্ণনাটা আরেকটু স্পষ্ট করে আবার চেষ্টা করো।"
              : "The AI reply did not contain a complete website. Please describe it a little more clearly and try again.",
        };
      }

      recordUsage("websiteBuilder", "success", Date.now() - startedAt);
      return { mode: "live" as const, html, message: null };
    }),
});
