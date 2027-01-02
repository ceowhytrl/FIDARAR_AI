/**
 * YouTube search grounding for FIDARAR AI chat.
 *
 * Uses the official YouTube Data API v3 with the server-only env
 * var YOUTUBE_API_KEY (the owner adds it in Vercel; it never
 * reaches the client). No scraping — that is against YouTube's
 * terms. Without a key the feature is honestly off: the model is
 * told to say YouTube search is not enabled yet and to never
 * invent video links.
 *
 * Quota: a search.list call costs 100 units; the free quota is
 * 10,000 units/day (~100 searches/day). So the API is called only
 * for clearly YouTube-shaped questions, and results are cached.
 *
 * A YouTube link pasted by the user needs no key: the public
 * oEmbed endpoint returns the video's title and channel.
 */

import { buildSearchQuery, type WebSearchResult } from "./webSearch.js";

const TIMEOUT_MS = 2_500;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 100;
const USER_AGENT = "FIDARAR-AI/1.0 (WHYTRL; +https://fidararai.vercel.app)";

const searchCache = new Map<string, { at: number; results: WebSearchResult[] }>();
const oembedCache = new Map<string, { at: number; result: WebSearchResult | null }>();

export function isYouTubeConfigured(): boolean {
  return (process.env.YOUTUBE_API_KEY ?? "").trim().length > 0;
}

/** Making/editing a video or writing a song is not a search. */
const NOT_YOUTUBE_PATTERNS: RegExp[] = [
  /(ভিডিও|video)[^.?!]*(বানাও|বানাতে|বানানো|তৈরি|এডিট|সম্পাদনা|edit|make|create|shoot)/i,
  /(make|create|edit|shoot)[^.?!]*\bvideo\b/i,
  /গান\s*(লিখ|রচনা)/,
  /\bwrite\b[^.?!]*\bsong\b/i,
];

/** Clearly YouTube-shaped requests (Bangla + English). */
const YOUTUBE_PATTERNS: RegExp[] = [
  /(ইউটিউব|youtube|youtu\.be)/i,
  /(ভিডিও|video)\s*(দাও|দিন|দেখাও|খুঁজে|চাই|লিংক|link|please)/i,
  /(খুঁজে দাও|খুঁজে দিন|search|find)[^.?!]*(ভিডিও|video|গান|song)/i,
  /(গান|ওয়াজ|লেকচার|lecture)\s*(শুনতে চাই|শোনাও|দাও|দিন|খুঁজে)/i,
  /\b(find|search|show|give|watch|play)\b[^.?!]*\b(video|song|lecture)\b/i,
  /\b(video|song)\s+(of|about|for|on)\b/i,
  /(দেখতে চাই|শুনতে চাই)[^.?!]*(ভিডিও|গান|ওয়াজ)/,
];

export function isYouTubeQuestion(message: string): boolean {
  const text = message.trim();
  if (text.length < 4) return false;
  if (NOT_YOUTUBE_PATTERNS.some(p => p.test(text))) return false;
  return YOUTUBE_PATTERNS.some(p => p.test(text));
}

const VIDEO_ID = "[A-Za-z0-9_-]{11}";
const YOUTUBE_URL_PATTERNS: RegExp[] = [
  new RegExp(
    `https?://(?:www\\.|m\\.|music\\.)?youtube\\.com/watch\\?[^\\s]*\\bv=(${VIDEO_ID})`,
    "i"
  ),
  new RegExp(`https?://youtu\\.be/(${VIDEO_ID})`, "i"),
  new RegExp(
    `https?://(?:www\\.|m\\.)?youtube\\.com/(?:shorts|live|embed)/(${VIDEO_ID})`,
    "i"
  ),
];

/** First YouTube video id in the message, or null. */
export function extractYouTubeVideoId(message: string): string | null {
  for (const pattern of YOUTUBE_URL_PATTERNS) {
    const match = message.match(pattern);
    if (match) return match[1];
  }
  return null;
}

/**
 * Search query from the question's core: personal data stripped by
 * buildSearchQuery, then the YouTube-shaped filler removed so the
 * API searches for the topic, not for "ভিডিও দাও".
 */
/**
 * Request filler, removed token by token. Token matching matters:
 * buildSearchQuery already strips a trailing "দাও", so a phrase
 * pattern like "খুঁজে দাও" never matches and a lone "খুঁজে" used
 * to survive into the query — YouTube then matched old videos
 * whose titles contain "খুঁজে". English words match whole tokens
 * only, so topics like "showcase" stay intact.
 */
const QUERY_FILLER = new Set([
  // Bangla
  "ইউটিউবে",
  "ইউটিউব",
  "ভিডিও",
  "লিংক",
  "খুঁজে",
  "খোঁজ",
  "দাও",
  "দিন",
  "দেখাও",
  "শোনাও",
  "দেখতে",
  "শুনতে",
  "চাই",
  "আমাকে",
  "একটা",
  "একটি",
  // English
  "youtube",
  "youtu.be",
  "video",
  "videos",
  "link",
  "find",
  "search",
  "show",
  "me",
  "give",
  "watch",
  "play",
  "please",
  "a",
  "an",
  "about",
  "for",
  "on",
  "of",
]);

export function buildYouTubeQuery(message: string): string {
  const kept: string[] = [];
  for (const token of buildSearchQuery(message).split(/\s+/)) {
    const bare = token.replace(/[?।.,!]+$/u, "");
    if (!bare) continue;
    if (QUERY_FILLER.has(bare.toLowerCase())) {
      // "ক্রিকেটের ভিডিও" → "ক্রিকেট": the possessive belonged to
      // the removed word, and the bare topic searches better.
      if (
        (bare === "ভিডিও" || bare.toLowerCase() === "video") &&
        kept.length > 0 &&
        kept[kept.length - 1].endsWith("ের")
      ) {
        kept[kept.length - 1] = kept[kept.length - 1].slice(0, -2);
      }
      continue;
    }
    kept.push(bare);
  }
  return kept.join(" ").trim().slice(0, 120);
}

function decodeEntities(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&")
    .trim();
}

interface YouTubeSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    publishedAt?: string;
    description?: string;
  };
}

/** Map a search.list response to results. Exported for tests. */
export function parseYouTubeSearchResponse(
  data: unknown,
  language: "en" | "bn"
): WebSearchResult[] {
  const items =
    (data as { items?: YouTubeSearchItem[] } | null)?.items ?? [];
  const results: WebSearchResult[] = [];
  for (const item of items) {
    const videoId = item.id?.videoId;
    const title = decodeEntities(item.snippet?.title ?? "");
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId) || !title) continue;
    const channel = decodeEntities(item.snippet?.channelTitle ?? "");
    const date = (item.snippet?.publishedAt ?? "").slice(0, 10);
    const description = decodeEntities(item.snippet?.description ?? "")
      .replace(/\s+/g, " ")
      .slice(0, 200);
    const meta =
      language === "bn"
        ? [channel && `চ্যানেল: ${channel}`, date && `প্রকাশ: ${date}`]
        : [channel && `Channel: ${channel}`, date && `Published: ${date}`];
    results.push({
      title,
      snippet: [...meta.filter(Boolean), description]
        .filter(Boolean)
        .join(" · ")
        .slice(0, 300),
      url: `https://www.youtube.com/watch?v=${videoId}`,
      source: "YouTube",
      ...(date ? { date } : {}),
    });
  }
  return results;
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "user-agent": USER_AGENT, accept: "application/json" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/**
 * Search YouTube via the Data API. Returns [] when no key is set
 * (feature honestly off) or the query is empty. Throws on API
 * failure so the caller can record usage; the key is never in the
 * error or any log.
 */
export async function searchYouTube(
  rawMessage: string,
  language: "en" | "bn"
): Promise<WebSearchResult[]> {
  const apiKey = (process.env.YOUTUBE_API_KEY ?? "").trim();
  if (!apiKey) return [];
  const query = buildYouTubeQuery(rawMessage);
  if (!query) return [];
  const cacheKey = `${language}:${query.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.results;

  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    maxResults: "5",
    regionCode: "BD",
    relevanceLanguage: language,
    safeSearch: "moderate",
    q: query,
    key: apiKey,
  });
  const data = await fetchJson(
    `https://www.googleapis.com/youtube/v3/search?${params}`
  );
  const results = parseYouTubeSearchResponse(data, language);
  if (searchCache.size >= CACHE_MAX) searchCache.clear();
  searchCache.set(cacheKey, { at: Date.now(), results });
  return results;
}

/**
 * Title/channel for a user-pasted YouTube link via oEmbed — no
 * API key needed. Null when the video is unavailable/private or
 * the lookup fails; never throws.
 */
export async function fetchYouTubeLinkInfo(
  videoId: string,
  language: "en" | "bn"
): Promise<WebSearchResult | null> {
  const cached = oembedCache.get(videoId);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.result;
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  let result: WebSearchResult | null = null;
  try {
    const data = (await fetchJson(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`
    )) as { title?: string; author_name?: string };
    const title = decodeEntities(data.title ?? "");
    const channel = decodeEntities(data.author_name ?? "");
    if (title) {
      result = {
        title,
        snippet:
          language === "bn"
            ? `YouTube ভিডিও${channel ? ` · চ্যানেল: ${channel}` : ""}`
            : `YouTube video${channel ? ` · Channel: ${channel}` : ""}`,
        url: watchUrl,
        source: "YouTube",
      };
    }
  } catch {
    result = null;
  }
  if (oembedCache.size >= CACHE_MAX) oembedCache.clear();
  oembedCache.set(videoId, { at: Date.now(), result });
  return result;
}

export type YouTubeContextState =
  | "results"
  | "link-info"
  | "not-configured"
  | "switched-off"
  | "no-results";

/**
 * Context block for the model. The honest states matter as much
 * as the results: without real results the model must say so and
 * must never invent a video link.
 */
export function formatYouTubeContext(
  results: WebSearchResult[],
  language: "en" | "bn",
  state: YouTubeContextState
): string {
  const bn = language === "bn";
  if (state === "not-configured" || state === "switched-off") {
    return bn
      ? "ব্যবহারকারী YouTube ভিডিও খুঁজতে চেয়েছে, কিন্তু FIDARAR AI-তে YouTube search এখনো চালু হয়নি। সৎভাবে সেটা বলো, বিষয়টা সম্পর্কে সাধারণ তথ্য/পরামর্শ দিতে পারো, কিন্তু কোনো video link বানিয়ে দিয়ো না — ভুয়া link দেওয়া সম্পূর্ণ নিষেধ।"
      : "The user asked to find a YouTube video, but YouTube search is not enabled in FIDARAR AI yet. Say so honestly, you may still give general information or advice about the topic, but never invent a video link — fabricated links are strictly forbidden.";
  }
  if (state === "no-results" || results.length === 0) {
    return bn
      ? "YouTube-এ খুঁজে কোনো ভিডিও পাওয়া যায়নি। সৎভাবে সেটা বলো, অন্য শব্দে খুঁজতে পরামর্শ দিতে পারো, কিন্তু কোনো video link বানিয়ে দিয়ো না।"
      : "A YouTube search found no videos. Say so honestly, you may suggest different search words, but never invent a video link.";
  }
  const lines = results.map(
    (r, i) => `[${i + 1}] ${r.title} (${r.source})\n${r.snippet}\n${r.url}`
  );
  const instruction =
    state === "link-info"
      ? bn
        ? "ব্যবহারকারী একটি YouTube link দিয়েছে; নিচে সেই ভিডিওর আসল title ও channel দেওয়া হলো। এগুলোর ভিত্তিতে উত্তর দাও। ভিডিওর ভেতরে কী আছে তা তুমি দেখতে পাও না — সেটা নিয়ে আন্দাজে কিছু বলো না। উত্তরের শেষে নিজে 'সূত্র:' block লিখো না — server নিজেই সূত্র যোগ করে দেয়।"
        : "The user shared a YouTube link; the video's real title and channel follow. Answer based on them. You cannot see inside the video — do not guess its contents. Do not write a 'Sources:' block yourself — the server appends the sources automatically."
      : bn
        ? "নিচে YouTube search-এর আসল ফলাফল দেওয়া হলো। সবগুলো ভিডিওই title ও channelসহ তালিকায় রাখো যাতে ব্যবহারকারী বেছে নিতে পারে — যতগুলো ফলাফল, ততগুলোই, কোনোটা বাদ দিয়ো না। শুধু এই ফলাফলের ভিডিওর কথাই বলো, নিজে কোনো video link বানিয়ো না। উত্তরের শেষে নিজে 'সূত্র:' block বা link লিখো না — server নিজেই প্রতিটা ভিডিওর link সূত্রে যোগ করে দেয়।"
        : "Real YouTube search results follow. List every video with its title and channel so the user can choose — as many as there are results, none omitted. Only mention videos from these results; never invent a video link. Do not write a 'Sources:' block or links yourself — the server appends a link for every video automatically.";
  return `${instruction}\n\n${lines.join("\n\n")}`;
}

/** Honest note appended server-side in demo mode (no model). */
export function youTubeDemoNote(
  language: "en" | "bn",
  state: YouTubeContextState
): string {
  if (state === "not-configured" || state === "switched-off") {
    return language === "bn"
      ? "\n\nYouTube search এখনো চালু হয়নি, তাই আসল ভিডিও খুঁজে দিতে পারছি না।"
      : "\n\nYouTube search is not enabled yet, so I cannot find real videos.";
  }
  if (state === "no-results") {
    return language === "bn"
      ? "\n\nYouTube-এ খুঁজে কোনো ভিডিও পাওয়া যায়নি।"
      : "\n\nNo videos were found on YouTube.";
  }
  return "";
}

/** Test helper. */
export function clearYouTubeCacheForTests() {
  searchCache.clear();
  oembedCache.clear();
}
