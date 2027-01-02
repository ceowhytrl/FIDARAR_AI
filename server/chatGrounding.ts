/**
 * Shared chat grounding: decides what real-world context a chat
 * message gets before the model answers.
 *
 * - A pasted YouTube link → oEmbed title/channel (no key needed).
 * - A YouTube-shaped request → YouTube Data API search when the
 *   key is set; otherwise an honest "not enabled yet" context so
 *   the model never invents video links.
 * - A factual/current question → free web search (Wikipedia,
 *   DuckDuckGo, news RSS).
 *
 * Both chat paths (streaming and tRPC) use this so behaviour
 * cannot drift between them. The server, not the model, appends
 * the সূত্র/Sources block from `results`.
 */

import { getPlatformSettings, recordUsage } from "./platformState.js";
import {
  formatSearchContext,
  searchWeb,
  shouldSearchWeb,
  type WebSearchResult,
} from "./webSearch.js";
import {
  extractYouTubeVideoId,
  fetchYouTubeLinkInfo,
  formatYouTubeContext,
  isYouTubeConfigured,
  isYouTubeQuestion,
  searchYouTube,
  youTubeDemoNote,
} from "./youtubeSearch.js";

export interface ChatGrounding {
  /** System-message context for the model ("" when none). */
  context: string;
  /** Real results behind the context, for the server সূত্র block. */
  results: WebSearchResult[];
  language: "en" | "bn";
  /**
   * Honest note for demo mode, where no model reads the context
   * (e.g. YouTube search not enabled yet). "" when not needed.
   */
  demoNote: string;
}

export async function groundingFor(
  message: string,
  onSearching?: () => void
): Promise<ChatGrounding> {
  const language: "en" | "bn" = /[\u0980-\u09FF]/.test(message) ? "bn" : "en";
  const features = getPlatformSettings().features;
  const none: ChatGrounding = { context: "", results: [], language, demoNote: "" };

  // 1. A pasted YouTube link: identify the video (oEmbed, no key).
  const videoId = extractYouTubeVideoId(message);
  if (videoId && features.youtubeSearch) {
    onSearching?.();
    const startedAt = Date.now();
    const info = await fetchYouTubeLinkInfo(videoId, language).catch(() => null);
    recordUsage(
      "youtubeSearch",
      info ? "success" : "failure",
      Date.now() - startedAt
    );
    if (info) {
      return {
        context: formatYouTubeContext([info], language, "link-info"),
        results: [info],
        language,
        demoNote: "",
      };
    }
    // Unavailable/private video: fall through to normal handling.
  }

  // 2. A YouTube-shaped request.
  if (isYouTubeQuestion(message)) {
    if (!features.youtubeSearch) {
      return {
        context: formatYouTubeContext([], language, "switched-off"),
        results: [],
        language,
        demoNote: youTubeDemoNote(language, "switched-off"),
      };
    }
    if (!isYouTubeConfigured()) {
      return {
        context: formatYouTubeContext([], language, "not-configured"),
        results: [],
        language,
        demoNote: youTubeDemoNote(language, "not-configured"),
      };
    }
    onSearching?.();
    const startedAt = Date.now();
    const results = await searchYouTube(message, language).catch(() => null);
    recordUsage(
      "youtubeSearch",
      results && results.length > 0 ? "success" : "failure",
      Date.now() - startedAt
    );
    if (!results || results.length === 0) {
      return {
        context: formatYouTubeContext([], language, "no-results"),
        results: [],
        language,
        demoNote: youTubeDemoNote(language, "no-results"),
      };
    }
    return {
      context: formatYouTubeContext(results, language, "results"),
      results,
      language,
      demoNote: "",
    };
  }

  // 3. Factual / current question: free web search.
  if (!features.webSearch || !shouldSearchWeb(message)) return none;
  onSearching?.();
  const startedAt = Date.now();
  const outcome = await searchWeb(message, language).catch(() => null);
  recordUsage(
    "webSearch",
    outcome && outcome.results.length > 0 ? "success" : "failure",
    Date.now() - startedAt
  );
  return {
    context: outcome ? formatSearchContext(outcome.results, language) : "",
    results: outcome?.results ?? [],
    language,
    demoNote: "",
  };
}
