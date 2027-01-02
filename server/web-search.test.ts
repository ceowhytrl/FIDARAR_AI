import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildSearchQuery,
  clearWebSearchCacheForTests,
  formatSearchContext,
  isNewsQuestion,
  parseRss,
  searchWeb,
  shouldSearchWeb,
} from "./webSearch.js";
import { fidararSystemPrompt, todayInDhaka } from "./fidararPrompt.js";
import {
  getPlatformSettings,
  getUsageOverview,
  recordUsage,
  resetPlatformStateForTests,
  updatePlatformSettings,
} from "./platformState.js";

describe("search trigger detection", () => {
  it("searches for factual / current questions (Bangla + English)", () => {
    expect(shouldSearchWeb("আজকের খবর কী?")).toBe(true);
    expect(shouldSearchWeb("ঢাকার আবহাওয়া এখন কেমন?")).toBe(true);
    expect(shouldSearchWeb("সোনার দাম কত আজ?")).toBe(true);
    expect(shouldSearchWeb("বাংলাদেশের প্রধানমন্ত্রী কে?")).toBe(true);
    expect(shouldSearchWeb("WHYTRL এর লিংক দাও")).toBe(true);
    expect(shouldSearchWeb("What is the capital of Japan?")).toBe(true);
    expect(shouldSearchWeb("latest news about Bangladesh")).toBe(true);
    expect(shouldSearchWeb("ঢাকা সম্পর্কে বলো")).toBe(true);
  });

  it("does not search for creative, code, math or greeting", () => {
    expect(shouldSearchWeb("হ্যালো")).toBe(false);
    expect(shouldSearchWeb("একটা গল্প লিখে দাও")).toBe(false);
    expect(shouldSearchWeb("কবিতা লিখো")).toBe(false);
    expect(shouldSearchWeb("write a poem about rain")).toBe(false);
    expect(shouldSearchWeb("2+2")).toBe(false);
    expect(shouldSearchWeb("তুমি কে?")).toBe(false);
    expect(shouldSearchWeb("অনুবাদ করো: আমি ভালো আছি")).toBe(false);
  });
});

describe("query building keeps personal data out", () => {
  it("strips emails, phone numbers and long digit runs", () => {
    const q = buildSearchQuery(
      "আমার email test@example.com, ফোন 01712345678, ঢাকার খবর কী?"
    );
    expect(q).not.toContain("test@example.com");
    expect(q).not.toContain("01712345678");
    expect(q).toContain("ঢাকা");
  });
});

describe("source formatting", () => {
  it("numbers sources and asks for citations in the user language", () => {
    const ctx = formatSearchContext(
      [
        {
          title: "ঢাকা",
          snippet: "বাংলাদেশের রাজধানী",
          url: "https://bn.wikipedia.org/wiki/ঢাকা",
          source: "বাংলা উইকিপিডিয়া",
        },
      ],
      "bn"
    );
    expect(ctx).toContain("[1] ঢাকা");
    expect(ctx).toContain("https://bn.wikipedia.org/wiki/ঢাকা");
    expect(ctx).toContain("সূত্র");
    expect(formatSearchContext([], "en")).toBe("");
  });
});

describe("searchWeb resilience", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearWebSearchCacheForTests();
  });

  it("returns empty results instead of throwing when sources fail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      })
    );
    const outcome = await searchWeb("ঢাকার খবর কী?", "bn");
    expect(outcome.results).toEqual([]);
    expect(outcome.sourcesUsed).toEqual([]);
  });

  it("parses Wikipedia results and caches repeat questions", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes("wikipedia.org")) {
        return {
          ok: true,
          json: async () => ({
            query: {
              search: [
                {
                  title: "ঢাকা",
                  snippet: "<span>ঢাকা</span> বাংলাদেশের রাজধানী",
                },
              ],
            },
          }),
        };
      }
      throw new Error("other source down");
    });
    vi.stubGlobal("fetch", fetchMock);
    const first = await searchWeb("ঢাকা কোথায়?", "bn");
    expect(first.results.length).toBeGreaterThan(0);
    expect(first.results[0].snippet).not.toContain("<span>");
    const callsAfterFirst = fetchMock.mock.calls.length;
    const second = await searchWeb("ঢাকা কোথায়?", "bn");
    expect(second.fromCache).toBe(true);
    expect(fetchMock.mock.calls.length).toBe(callsAfterFirst);
  });
});

describe("system prompt", () => {
  it("knows today's date, official links, and never names a provider", () => {
    const prompt = fidararSystemPrompt();
    expect(prompt).toContain(todayInDhaka());
    expect(prompt).toContain("https://whytrl.vercel.app");
    expect(prompt).toContain("https://fidararai.vercel.app");
    expect(prompt).not.toMatch(
      /openai|gemini|groq|hugging\s?face|gpt-|llama|chatgpt|claude|perplexity/i
    );
  });
});

describe("admin web-search toggle + usage", () => {
  it("toggle flips and usage counter records searches", () => {
    resetPlatformStateForTests();
    expect(getPlatformSettings().features.webSearch).toBe(true);
    updatePlatformSettings({ features: { webSearch: false } });
    expect(getPlatformSettings().features.webSearch).toBe(false);
    recordUsage("webSearch", "success", 1200);
    const row = getUsageOverview().rows.find(r => r.key === "webSearch");
    expect(row?.total).toBe(1);
    expect(row?.success).toBe(1);
    resetPlatformStateForTests();
  });
});

describe("news RSS", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearWebSearchCacheForTests();
  });

  it("detects news questions, not general facts or creative asks", () => {
    expect(isNewsQuestion("আজকের খবর কী?")).toBe(true);
    expect(isNewsQuestion("বাংলাদেশের সর্বশেষ সংবাদ দাও")).toBe(true);
    expect(isNewsQuestion("latest news about Bangladesh")).toBe(true);
    expect(isNewsQuestion("বাংলাদেশের রাজধানী কোথায়?")).toBe(false);
    expect(isNewsQuestion("খবর নিয়ে একটা গল্প লিখে দাও")).toBe(false);
  });

  it("parses RSS items with CDATA, entities and dates", () => {
    const xml = `<?xml version="1.0"?><rss><channel>
      <item><title><![CDATA[ঢাকায় বৃষ্টি]]></title>
      <link>https://example.com/a?x=1&amp;y=2</link>
      <description>আজ &quot;ঢাকায়&quot; ভারী বৃষ্টি হয়েছে।</description>
      <pubDate>Sat, 02 Jan 2027 09:20:13 GMT</pubDate></item>
      <item><title>ভাঙা item</title><link>not-a-url</link></item>
    </channel></rss>`;
    const items = parseRss(xml, "টেস্ট সংবাদ");
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("ঢাকায় বৃষ্টি");
    expect(items[0].url).toBe("https://example.com/a?x=1&y=2");
    expect(items[0].snippet).toContain('"ঢাকায়"');
    expect(items[0].publishedAt).toBe(Date.parse("Sat, 02 Jan 2027 09:20:13 GMT"));
    expect(parseRss("<html>not rss</html>", "x")).toEqual([]);
  });

  it("puts keyword-matching headlines first for news questions", async () => {
    const rss = (items: string) =>
      `<?xml version="1.0"?><rss><channel>${items}</channel></rss>`;
    const item = (title: string, link: string, date: string) =>
      `<item><title>${title}</title><link>${link}</link><description>${title} বিস্তারিত</description><pubDate>${date}</pubDate></item>`;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("bbci.co.uk")) {
          return {
            ok: true,
            text: async () =>
              rss(
                item("ক্রিকেটে বাংলাদেশের জয়", "https://bbc.example/1", "Sat, 02 Jan 2027 10:00:00 GMT") +
                  item("ঢাকায় যানজট", "https://bbc.example/2", "Sat, 02 Jan 2027 11:00:00 GMT")
              ),
          };
        }
        if (u.includes("prothomalo.com")) {
          return {
            ok: true,
            text: async () =>
              rss(item("বাজারে চালের দাম বেড়েছে", "https://pa.example/1", "Sat, 02 Jan 2027 12:00:00 GMT")),
          };
        }
        throw new Error("other source down");
      })
    );
    const outcome = await searchWeb("ক্রিকেটের খবর কী?", "bn");
    expect(outcome.results[0].title).toContain("ক্রিকেটে");
    expect(outcome.results[0].source).toBe("BBC News বাংলা");
    expect(outcome.results[0].snippet).toContain("(2027-01-02)");
    expect(outcome.sourcesUsed).toContain("প্রথম আলো");
  });
});
