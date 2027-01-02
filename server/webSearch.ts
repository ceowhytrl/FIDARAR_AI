/**
 * Free web-search grounding for FIDARAR AI chat.
 *
 * Sources (no API key): Wikipedia (বাংলা + English), DuckDuckGo
 * Instant Answers, and — for news questions — free RSS feeds from
 * news outlets (BBC Bangla + Prothom Alo for Bangla; BBC World,
 * Al Jazeera + Prothom Alo English for English). Feeds verified
 * live 2027-01-02; rejected then: Daily Star (feed stale since
 * 2022), Jugantor / Kaler Kantho / Samakal (403 bot block),
 * Dhaka Tribune / Ittefaq (no feed, 404), Bing RSS (irrelevant).
 * Facebook/YouTube live posts cannot be searched for free (their
 * APIs need app review / quota keys), so they are not sources.
 * Each source is best-effort with a short timeout; a failing
 * source is silently dropped so chat never breaks.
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

/** News-intent signals: these questions get RSS headlines first. */
const NEWS_PATTERNS: RegExp[] = [
  /(খবর|সংবাদ|শিরোনাম|আজকের ঘটনা|সর্বশেষ আপডেট|ব্রেকিং)/,
  /\b(news|headlines?|breaking|latest updates?|what happened today)\b/i,
];

export function isNewsQuestion(message: string): boolean {
  const text = message.trim();
  if (NO_SEARCH_PATTERNS.some(p => p.test(text))) return false;
  return NEWS_PATTERNS.some(p => p.test(text));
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

/* ---------------- News RSS ---------------- */

interface NewsFeed {
  name: string;
  url: string;
}

/** Verified working 2027-01-02 (see header for rejected feeds). */
const NEWS_FEEDS: Record<"bn" | "en", NewsFeed[]> = {
  bn: [
    { name: "BBC News বাংলা", url: "https://feeds.bbci.co.uk/bengali/rss.xml" },
    { name: "প্রথম আলো", url: "https://www.prothomalo.com/feed" },
  ],
  en: [
    { name: "BBC News", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
    { name: "Al Jazeera", url: "https://www.aljazeera.com/xml/rss/all.xml" },
    { name: "Prothom Alo English", url: "https://en.prothomalo.com/feed" },
  ],
};

const FEED_CACHE_TTL_MS = 5 * 60 * 1000;
/** Prothom Alo's feed is ~0.5–1 MB; the first chunk has plenty. */
const FEED_MAX_BYTES = 512 * 1024;
const feedCache = new Map<string, { at: number; items: NewsItem[] }>();

export interface NewsItem {
  title: string;
  snippet: string;
  url: string;
  source: string;
  publishedAt: number; // epoch ms, 0 when the feed gives no date
}

function xmlTag(block: string, tag: string): string {
  const match = block.match(
    new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`, "i")
  );
  return match ? stripHtml(match[1]) : "";
}

/** Minimal RSS 2.0 parser (no new dependency). Exported for tests. */
export function parseRss(xml: string, sourceName: string): NewsItem[] {
  const items: NewsItem[] = [];
  for (const match of xml.matchAll(/<item[^>]*>([\s\S]*?)<\/item>/gi)) {
    const block = match[1];
    const title = xmlTag(block, "title");
    const url = xmlTag(block, "link");
    if (!title || !/^https?:\/\//i.test(url)) continue;
    const description = xmlTag(block, "description");
    const pubDate = xmlTag(block, "pubDate");
    const publishedAt = pubDate ? Date.parse(pubDate) : NaN;
    items.push({
      title: title.slice(0, 200),
      snippet: (description || title).slice(0, 300),
      url,
      source: sourceName,
      publishedAt: Number.isNaN(publishedAt) ? 0 : publishedAt,
    });
  }
  return items;
}

async function fetchFeedText(
  url: string,
  signal: AbortSignal
): Promise<string> {
  const res = await fetch(url, {
    signal,
    headers: {
      "user-agent": USER_AGENT,
      accept: "application/rss+xml, application/xml, text/xml",
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!res.body) return (await res.text()).slice(0, FEED_MAX_BYTES);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    text += decoder.decode(value, { stream: true });
    if (bytes >= FEED_MAX_BYTES) {
      await reader.cancel().catch(() => undefined);
      break;
    }
  }
  return text;
}

async function fetchFeed(
  feed: NewsFeed,
  signal: AbortSignal
): Promise<NewsItem[]> {
  const cached = feedCache.get(feed.url);
  if (cached && Date.now() - cached.at < FEED_CACHE_TTL_MS) {
    return cached.items;
  }
  const items = parseRss(await fetchFeedText(feed.url, signal), feed.name);
  if (items.length > 0) feedCache.set(feed.url, { at: Date.now(), items });
  return items;
}

/** Words that say "news" but are not the topic itself. */
const NEWS_STOPWORDS = new Set([
  "খবর", "সংবাদ", "শিরোনাম", "আজকের", "আজকে", "আজ", "সর্বশেষ", "সাম্প্রতিক",
  "ঘটনা", "আপডেট", "ব্রেকিং", "কী", "কি", "কোনো", "বলো", "জানাও", "দাও",
  "news", "headline", "headlines", "breaking", "latest", "update", "updates",
  "today", "what", "happened", "the", "about", "tell", "give", "me",
]);

function newsKeywords(query: string): string[] {
  return query
    .toLowerCase()
    // \p{M} keeps Bangla vowel signs (ি ে া) inside the word.
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(w => w.length >= 2 && !NEWS_STOPWORDS.has(w))
    // Light Bangla stemming so "ক্রিকেটের খবর" matches a headline
    // saying "ক্রিকেটে": drop common case suffixes.
    .map(w => {
      const stemmed = w.replace(/(গুলো|দের|ের|তে|কে|য়|টা|টি)$/u, "");
      return stemmed.length >= 3 ? stemmed : w;
    });
}

/**
 * Recent headlines for a news question. Keyword matches in the
 * headline rank first, then newest; a general "আজকের খবর" simply
 * gets the latest headlines from each outlet.
 */
async function searchNews(
  query: string,
  language: "en" | "bn",
  signalFor: () => AbortSignal
): Promise<WebSearchResult[]> {
  const feeds = NEWS_FEEDS[language];
  const settled = await Promise.allSettled(
    feeds.map(feed => fetchFeed(feed, signalFor()))
  );
  const keywords = newsKeywords(query);
  const scored: Array<{ item: NewsItem; score: number }> = [];
  for (const outcome of settled) {
    if (outcome.status !== "fulfilled") continue;
    const perFeed = outcome.value
      .map(item => {
        const title = item.title.toLowerCase();
        const body = item.snippet.toLowerCase();
        let score = 0;
        for (const word of keywords) {
          if (title.includes(word)) score += 2;
          else if (body.includes(word)) score += 1;
        }
        return { item, score };
      })
      .sort(
        (a, b) =>
          b.score - a.score || b.item.publishedAt - a.item.publishedAt
      )
      .slice(0, 3);
    scored.push(...perFeed);
  }
  scored.sort(
    (a, b) => b.score - a.score || b.item.publishedAt - a.item.publishedAt
  );
  return scored.slice(0, 6).map(({ item }) => ({
    title: item.title,
    snippet: item.publishedAt
      ? `(${new Date(item.publishedAt).toISOString().slice(0, 10)}) ${item.snippet}`
      : item.snippet,
    url: item.url,
    source: item.source,
  }));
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

  const newsQuestion = isNewsQuestion(rawMessage);
  const jobs: Array<Promise<WebSearchResult[]>> = [
    // Primary-language Wikipedia only: the other edition mostly
    // adds irrelevant hits for the same query.
    searchWikipedia(query, language, signalFor()),
    searchDuckDuckGo(query, signalFor()),
  ];
  if (newsQuestion) {
    jobs.unshift(searchNews(query, language, signalFor));
  }
  const settled = await Promise.allSettled(jobs.map(j => withTimeout(j)));
  clearTimeout(overallTimer);

  // Keep job order (news first when present) even if a job failed.
  const lists = settled.map(o =>
    o.status === "fulfilled" ? o.value : []
  );
  const seen = new Set<string>();
  const results: WebSearchResult[] = [];
  const take = (result: WebSearchResult | undefined) => {
    if (!result || !result.snippet || results.length >= 6) return false;
    const key = result.url.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    results.push(result);
    return true;
  };
  if (newsQuestion && lists.length > 0) {
    // Headlines lead (and fill the server সূত্র block); encyclopedia
    // hits only top up when feeds return little.
    for (const result of lists[0].slice(0, 5)) take(result);
    for (const list of lists.slice(1)) {
      for (const result of list) take(result);
    }
    for (const result of lists[0].slice(5)) take(result);
  } else {
    // Round-robin across sources so one noisy source cannot fill
    // every slot; the model sees a mix and can judge relevance.
    for (let i = 0; results.length < 6; i++) {
      let added = false;
      for (const list of lists) {
        if (take(list[i])) added = true;
        if (results.length >= 6) break;
      }
      if (!added) break;
    }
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
      ? "নিচে web search-এর ফলাফল দেওয়া হলো। এগুলোর ভিত্তিতে উত্তর দাও। ফলাফল খবরের headline হলে (তারিখসহ) সাম্প্রতিক খবরগুলো সহজভাবে সাজিয়ে বলো, পুরনো খবরকে আজকের বলে চালিয়ো না। উত্তরের শেষে নিজে 'সূত্র:' block বা source link লিখো না — server নিজেই সূত্র যোগ করে দেয়। 'সূত্র: নিজস্ব জ্ঞান' জাতীয় লাইনও কখনো লিখো না। ফলাফলে উত্তর না থাকলে নিজের জ্ঞান থেকে উত্তর দাও।"
      : "Web search results follow. Answer based on them. If the results are news headlines (with dates), summarise the recent ones clearly and never present old news as today's. Do NOT write a 'Sources:' block or source links yourself — the server appends the sources automatically. Never write a line like 'Source: own knowledge'. If the results do not contain the answer, answer from your own knowledge.";
  return `${instruction}\n\n${lines.join("\n\n")}`;
}

/** Test helper. */
export function clearWebSearchCacheForTests() {
  cache.clear();
  feedCache.clear();
}

/**
 * The sources block the SERVER appends to an answer (the model
 * cannot be trusted to cite). Max 3 links, duplicates removed —
 * except YouTube results, where all 5 videos the model lists
 * must keep their link. Empty string when there are no results —
 * no block, no "own knowledge" line.
 */
export function formatSourcesBlock(
  results: WebSearchResult[],
  language: "en" | "bn"
): string {
  const maxLinks = results.some(
    r => r.source === "YouTube" || /(^|\.)youtube\.com\/|youtu\.be\//i.test(r.url)
  )
    ? 5
    : 3;
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const result of results) {
    const key = result.url.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const title = result.title.replace(/[\[\]]/g, "").trim() || result.url;
    lines.push(`- [${title}](${result.url})`);
    if (lines.length >= maxLinks) break;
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
