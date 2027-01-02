/**
 * Free web-search grounding for FIDARAR AI chat.
 *
 * Sources (no API key): Wikipedia (বাংলা + English) and DuckDuckGo
 * Instant Answers. (Bing RSS was tested 2027-01-02 and returned
 * irrelevant results, so it is not used.) Each source is best-effort
 * with a short
 * timeout; a failing source is silently dropped so chat never breaks.
 * When a paid grounding provider (e.g. Google Search grounding) is
 * added later, implement it as another source here — callers only use
 * shouldSearchWeb / searchWeb / formatSearchContext.
 */

export interface WebSearchResult {
  title: string;
  snippet: string;
  url: string;
  source: string;
}

const SOURCE_TIMEOUT_MS = 2_500;
const OVERALL_TIMEOUT_MS = 3_800;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 100;
const cache = new Map<string, { at: number; results: WebSearchResult[] }>();

const USER_AGENT = "FIDARAR-AI/1.0 (WHYTRL; +https://fidararai.vercel.app)";

/** Questions that should NOT trigger a search: creative, code, math, chat. */
const NO_SEARCH_PATTERNS: RegExp[] = [
  /^(hi|hello|hey|হ্যালো|হাই|আসসালামু|সালাম|ধন্যবাদ|thanks|thank you|ok|ওকে|ঠিক আছে)[\s!.]*$/i,
  /(গল্প|কবিতা|ছড়া|গান|রচনা|চিঠি|দরখাস্ত|story|poem|song|essay|letter|joke|কৌতুক)\s*(লিখ|বানাও|শোনাও|write|make|tell)/i,
  /\b(write|make|tell|compose|create)\b[^.?!]*\b(story|poem|song|essay|letter|joke|paragraph)\b/i,
  /(write|লিখে দাও|লিখো|বানাও|বানিয়ে দাও).*(code|কোড|function|program|প্রোগ্রাম|script|html|css|javascript|python)/i,
  /\b(code|debug|function|algorithm|কোড|প্রোগ্রামিং)\b.*\b(কীভাবে|how|fix|ঠিক|লিখ)/i,
  /^[\d\s+\-*/().=%x×÷]+$/,
  /(যোগ|বিয়োগ|গুণ|ভাগ|calculate|হিসাব করো|সমাধান করো)\s*[:：]?\s*[\d০-৯]/,
  /(অনুবাদ|translate)\s*(করো|করে দাও|:)/i,
  /(তুমি কে|তোমার নাম|who are you|your name)/i,
];

/** Factual / current-information signals (Bangla + English). */
const SEARCH_PATTERNS: RegExp[] = [
  // Current / recent
  /(আজ|আজকে|এখন|বর্তমান|সর্বশেষ|সাম্প্রতিক|খবর|সংবাদ|লাইভ|today|now|current|latest|recent|news|live|breaking)/i,
  // Price / money / weather / results
  /(দাম|মূল্য|কত টাকা|price|cost|rate|exchange|ডলার|সোনার|আবহাওয়া|weather|temperature|তাপমাত্রা|score|স্কোর|ফলাফল|result|ম্যাচ)/i,
  // Factual question words
  /(^|\s)(কে|কার|কী|কি|কোথায়|কবে|কখন|কত|কোন|কারা|কাদের)(\s|\?|$)/,
  /\b(who|what|where|when|which|how many|how much|how old)\b/i,
  // Link / website requests
  /(লিংক|link|ওয়েবসাইট|website|url|ঠিকানা দাও)/i,
  // Explicit search request
  /(খুঁজে|খোঁজ|search|google|গুগল|ইন্টারনেটে|অনলাইনে দেখ)/i,
  // Known-entity style: "X সম্পর্কে বলো / X কী"
  /(সম্পর্কে (বলো|জানাও|লিখো)|about .{2,40}\??$)/i,
];

export function shouldSearchWeb(message: string): boolean {
  const text = message.trim();
  if (text.length < 4) return false;
  if (NO_SEARCH_PATTERNS.some(p => p.test(text))) return false;
  return SEARCH_PATTERNS.some(p => p.test(text));
}

/**
 * Build a search query from the question's core only. Personal data
 * (emails, phone numbers, long digit runs) never leaves the server.
 */
export function buildSearchQuery(message: string): string {
  let q = message
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, " ")
    .replace(/(\+?880|0)?1[3-9]\d{8}/g, " ")
    .replace(/\b\d{7,}\b/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // Drop common question filler so the query stays on the topic.
  q = q
    .replace(
      /^(আমাকে|দয়া করে|please|বলো তো|জানাও তো|বলুন তো)\s+/i,
      ""
    )
    .replace(
      /\s*(বলো|জানাও|বলুন|দাও|দিন|please)\s*[?।.]?\s*$/i,
      ""
    )
    // Trailing question words hurt full-text search relevance.
    .replace(/\s+(কোথায়|কী|কি|কে|কবে|কখন|কত|কোনটা|সম্পর্কে)\s*[?।.]?\s*$/i, "")
    .replace(/^(what|who|where|when|which)\s+(is|are|was|were)\s+/i, "")
    .trim();
  return q.slice(0, 120);
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchJson(url: string, signal: AbortSignal): Promise<unknown> {
  const res = await fetch(url, {
    signal,
    headers: { "user-agent": USER_AGENT, accept: "application/json" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function searchWikipedia(
  query: string,
  lang: "bn" | "en",
  signal: AbortSignal
): Promise<WebSearchResult[]> {
  const params = new URLSearchParams({
    action: "query",
    list: "search",
    srsearch: query,
    format: "json",
    srlimit: "3",
    srprop: "snippet",
  });
  const data = (await fetchJson(
    `https://${lang}.wikipedia.org/w/api.php?${params}`,
    signal
  )) as {
    query?: { search?: Array<{ title: string; snippet: string }> };
  };
  return (data.query?.search ?? []).map(item => ({
    title: item.title,
    snippet: stripHtml(item.snippet).slice(0, 300),
    url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(
      item.title.replace(/ /g, "_")
    )}`,
    source: lang === "bn" ? "বাংলা উইকিপিডিয়া" : "Wikipedia",
  }));
}

async function searchDuckDuckGo(
  query: string,
  signal: AbortSignal
): Promise<WebSearchResult[]> {
  const params = new URLSearchParams({
    q: query,
    format: "json",
    no_html: "1",
    skip_disambig: "1",
  });
  const data = (await fetchJson(
    `https://api.duckduckgo.com/?${params}`,
    signal
  )) as {
    Heading?: string;
    AbstractText?: string;
    AbstractURL?: string;
    AbstractSource?: string;
    Answer?: string;
    RelatedTopics?: Array<{
      Text?: string;
      FirstURL?: string;
      Topics?: Array<{ Text?: string; FirstURL?: string }>;
    }>;
  };
  const results: WebSearchResult[] = [];
  if (data.AbstractText && data.AbstractURL) {
    results.push({
      title: data.Heading || query,
      snippet: data.AbstractText.slice(0, 300),
      url: data.AbstractURL,
      source: data.AbstractSource || "DuckDuckGo",
    });
  }
  if (data.Answer) {
    results.push({
      title: data.Heading || query,
      snippet: stripHtml(String(data.Answer)).slice(0, 300),
      url: data.AbstractURL || "https://duckduckgo.com/",
      source: "DuckDuckGo",
    });
  }
  const topics = (data.RelatedTopics ?? []).flatMap(t =>
    t.Topics ? t.Topics : [t]
  );
  for (const topic of topics.slice(0, 3)) {
    if (topic.Text && topic.FirstURL) {
      results.push({
        title: topic.Text.split(" - ")[0].slice(0, 120),
        snippet: topic.Text.slice(0, 300),
        url: topic.FirstURL,
        source: "DuckDuckGo",
      });
    }
  }
  return results;
}

export interface WebSearchOutcome {
  results: WebSearchResult[];
  /** Source names that returned at least one result. */
  sourcesUsed: string[];
  fromCache: boolean;
}

/**
 * Search all free sources in parallel. Never throws: on total
 * failure returns empty results and chat continues from model
 * knowledge.
 */
export async function searchWeb(
  rawMessage: string,
  language: "en" | "bn"
): Promise<WebSearchOutcome> {
  const query = buildSearchQuery(rawMessage);
  if (!query) return { results: [], sourcesUsed: [], fromCache: false };
  const cacheKey = `${language}:${query.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return {
      results: cached.results,
      sourcesUsed: [...new Set(cached.results.map(r => r.source))],
      fromCache: true,
    };
  }

  const overall = new AbortController();
  const overallTimer = setTimeout(() => overall.abort(), OVERALL_TIMEOUT_MS);
  const withTimeout = <T>(p: Promise<T>): Promise<T> => {
    const source = new AbortController();
    const timer = setTimeout(() => source.abort(), SOURCE_TIMEOUT_MS);
    overall.signal.addEventListener("abort", () => source.abort(), {
      once: true,
    });
    return p.finally(() => clearTimeout(timer));
  };
  // Each source gets its own signal via a wrapper fetch signal:
  // we pass overall.signal combined with per-source timeout through
  // AbortSignal.any when available.
  const signalFor = (): AbortSignal => {
    const timeout = AbortSignal.timeout(SOURCE_TIMEOUT_MS);
    return typeof AbortSignal.any === "function"
      ? AbortSignal.any([overall.signal, timeout])
      : overall.signal;
  };

  const jobs: Array<Promise<WebSearchResult[]>> = [
    // Primary-language Wikipedia only: the other edition mostly
    // adds irrelevant hits for the same query.
    searchWikipedia(query, language, signalFor()),
    searchDuckDuckGo(query, signalFor()),
  ];
  const settled = await Promise.allSettled(jobs.map(j => withTimeout(j)));
  clearTimeout(overallTimer);

  // Round-robin across sources so one noisy source cannot fill
  // every slot; the model sees a mix and can judge relevance.
  const lists = settled
    .filter(
      (o): o is PromiseFulfilledResult<WebSearchResult[]> =>
        o.status === "fulfilled"
    )
    .map(o => o.value);
  const seen = new Set<string>();
  const results: WebSearchResult[] = [];
  for (let i = 0; results.length < 6; i++) {
    let added = false;
    for (const list of lists) {
      const result = list[i];
      if (!result || !result.snippet) continue;
      const key = result.url.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      results.push(result);
      added = true;
      if (results.length >= 6) break;
    }
    if (!added) break;
  }

  if (cache.size >= CACHE_MAX) cache.clear();
  cache.set(cacheKey, { at: Date.now(), results });
  return {
    results,
    sourcesUsed: [...new Set(results.map(r => r.source))],
    fromCache: false,
  };
}

/** Context block handed to the model with numbered sources. */
export function formatSearchContext(
  results: WebSearchResult[],
  language: "en" | "bn"
): string {
  if (results.length === 0) return "";
  const lines = results.map(
    (r, i) => `[${i + 1}] ${r.title} (${r.source})\n${r.snippet}\n${r.url}`
  );
  const instruction =
    language === "bn"
      ? "নিচে web search-এর ফলাফল দেওয়া হলো। এগুলোর ভিত্তিতে উত্তর দাও। উত্তরের শেষে নিজে 'সূত্র:' block বা source link লিখো না — server নিজেই সূত্র যোগ করে দেয়। 'সূত্র: নিজস্ব জ্ঞান' জাতীয় লাইনও কখনো লিখো না। ফলাফলে উত্তর না থাকলে নিজের জ্ঞান থেকে উত্তর দাও।"
      : "Web search results follow. Answer based on them. Do NOT write a 'Sources:' block or source links yourself — the server appends the sources automatically. Never write a line like 'Source: own knowledge'. If the results do not contain the answer, answer from your own knowledge.";
  return `${instruction}\n\n${lines.join("\n\n")}`;
}

/** Test helper. */
export function clearWebSearchCacheForTests() {
  cache.clear();
}

/**
 * The sources block the SERVER appends to an answer (the model
 * cannot be trusted to cite). Max 3 links, duplicates removed.
 * Empty string when there are no results — no block, no
 * "own knowledge" line.
 */
export function formatSourcesBlock(
  results: WebSearchResult[],
  language: "en" | "bn"
): string {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const result of results) {
    const key = result.url.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const title = result.title.replace(/[\[\]]/g, "").trim() || result.url;
    lines.push(`- [${title}](${result.url})`);
    if (lines.length >= 3) break;
  }
  if (lines.length === 0) return "";
  const label = language === "bn" ? "সূত্র:" : "Sources:";
  return `\n\n${label}\n${lines.join("\n")}`;
}

/**
 * Remove a sources block the model wrote anyway (it is told not
 * to), including "সূত্র: নিজস্ব জ্ঞান" lines, so the server block
 * is the only one. Only a trailing block is removed.
 */
export function stripModelSourcesBlock(text: string): string {
  return text
    .replace(/\n+\s*(সূত্র|Sources?)\s*:[\s\S]*$/i, "")
    .trimEnd();
}

/** Model answer + server sources block (block omitted if none). */
export function appendSources(
  answer: string,
  results: WebSearchResult[],
  language: "en" | "bn"
): string {
  return stripModelSourcesBlock(answer) + formatSourcesBlock(results, language);
}
