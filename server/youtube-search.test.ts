import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildYouTubeQuery,
  clearYouTubeCacheForTests,
  extractYouTubeVideoId,
  fetchYouTubeLinkInfo,
  formatYouTubeContext,
  isYouTubeConfigured,
  isYouTubeQuestion,
  parseYouTubeSearchResponse,
  searchYouTube,
} from "./youtubeSearch.js";
import { groundingFor } from "./chatGrounding.js";
import {
  getPlatformSettings,
  getUsageOverview,
  resetPlatformStateForTests,
  updatePlatformSettings,
} from "./platformState.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  clearYouTubeCacheForTests();
  resetPlatformStateForTests();
});

describe("YouTube trigger detection", () => {
  it("triggers for YouTube-shaped requests (Bangla + English)", () => {
    expect(isYouTubeQuestion("ইউটিউবে রবীন্দ্রসংগীত খুঁজে দাও")).toBe(true);
    expect(isYouTubeQuestion("ক্রিকেটের ভিডিও দাও")).toBe(true);
    expect(isYouTubeQuestion("একটা ওয়াজ শুনতে চাই")).toBe(true);
    expect(isYouTubeQuestion("গান শোনাও")).toBe(true);
    expect(isYouTubeQuestion("find a video about Dhaka")).toBe(true);
    expect(isYouTubeQuestion("show me a song video")).toBe(true);
    expect(isYouTubeQuestion("search youtube for html tutorial")).toBe(true);
  });

  it("does not trigger for general questions or making content", () => {
    expect(isYouTubeQuestion("বাংলাদেশের রাজধানী কোথায়?")).toBe(false);
    expect(isYouTubeQuestion("আজকের খবর কী?")).toBe(false);
    expect(isYouTubeQuestion("একটা ভিডিও বানাতে চাই, কীভাবে করব?")).toBe(false);
    expect(isYouTubeQuestion("how to edit a video")).toBe(false);
    expect(isYouTubeQuestion("একটা গান লিখে দাও")).toBe(false);
    expect(isYouTubeQuestion("হ্যালো")).toBe(false);
  });
});

describe("YouTube link recognition", () => {
  it("extracts ids from watch, youtu.be, shorts and live links", () => {
    expect(
      extractYouTubeVideoId("এইটা দেখো https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10")
    ).toBe("dQw4w9WgXcQ");
    expect(extractYouTubeVideoId("https://youtu.be/dQw4w9WgXcQ?si=abc")).toBe(
      "dQw4w9WgXcQ"
    );
    expect(
      extractYouTubeVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ")
    ).toBe("dQw4w9WgXcQ");
    expect(
      extractYouTubeVideoId("https://m.youtube.com/watch?v=dQw4w9WgXcQ")
    ).toBe("dQw4w9WgXcQ");
    expect(extractYouTubeVideoId("ঢাকার খবর কী?")).toBeNull();
    expect(extractYouTubeVideoId("https://example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
  });
});

describe("query building", () => {
  it("keeps only the topic: no ইউটিউব/ভিডিও/খুঁজে/দেখতে চাই filler", () => {
    // Regression: buildSearchQuery strips the trailing "দাও"
    // first, so "খুঁজে" used to survive and match old videos
    // whose titles contain it.
    expect(
      buildYouTubeQuery("ইউটিউবে বাংলাদেশের ক্রিকেটের ভিডিও খুঁজে দাও")
    ).toBe("বাংলাদেশের ক্রিকেট");
    expect(buildYouTubeQuery("ইউটিউবে রবীন্দ্রসংগীতের ভিডিও খুঁজে দাও")).toBe(
      "রবীন্দ্রসংগীত"
    );
    expect(buildYouTubeQuery("একটা ওয়াজ শুনতে চাই")).toBe("ওয়াজ");
    expect(buildYouTubeQuery("ক্রিকেটের ভিডিও দেখতে চাই")).toBe("ক্রিকেট");
  });

  it("keeps only the topic in English: no youtube/video/find/show me", () => {
    expect(buildYouTubeQuery("find me a video about Dhaka on youtube")).toBe(
      "Dhaka"
    );
    expect(buildYouTubeQuery("show me a song video")).toBe("song");
    expect(buildYouTubeQuery("search youtube for html tutorial")).toBe(
      "html tutorial"
    );
    // Whole-token matching: topic words containing filler survive.
    expect(buildYouTubeQuery("youtube video of showcase design")).toBe(
      "showcase design"
    );
  });

  it("keeps the topic, drops filler and personal data", () => {
    const q = buildYouTubeQuery("ইউটিউবে রবীন্দ্রসংগীতের ভিডিও খুঁজে দাও");
    expect(q).toContain("রবীন্দ্রসংগীত");
    expect(q).not.toContain("ইউটিউব");
    expect(q).not.toContain("ভিডিও");
    expect(q).not.toContain("খুঁজে");
    const withPersonal = buildYouTubeQuery(
      "youtube video of my song, email test@example.com phone 01712345678"
    );
    expect(withPersonal).not.toContain("test@example.com");
    expect(withPersonal).not.toContain("01712345678");
  });
});

describe("result formatting", () => {
  it("maps API items to title, channel/date snippet and watch link", () => {
    const results = parseYouTubeSearchResponse(
      {
        items: [
          {
            id: { videoId: "dQw4w9WgXcQ" },
            snippet: {
              title: "Rick Astley - Never Gonna Give You Up &quot;Official&quot;",
              channelTitle: "Rick Astley",
              publishedAt: "2009-10-25T06:57:33Z",
              description: "The official video",
            },
          },
          { id: {}, snippet: { title: "no id" } },
          { id: { videoId: "short" }, snippet: { title: "bad id" } },
        ],
      },
      "bn"
    );
    expect(results).toHaveLength(1);
    expect(results[0].title).toContain('"Official"');
    expect(results[0].snippet).toContain("চ্যানেল: Rick Astley");
    expect(results[0].snippet).toContain("2009-10-25");
    expect(results[0].url).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    );
    expect(results[0].source).toBe("YouTube");
  });

  it("honest context when not configured: say so, never invent links", () => {
    const ctx = formatYouTubeContext([], "bn", "not-configured");
    expect(ctx).toContain("চালু হয়নি");
    expect(ctx).toContain("ভুয়া link");
    const en = formatYouTubeContext([], "en", "no-results");
    expect(en).toContain("never invent a video link");
  });
});

describe("no API key: feature safely off", () => {
  it("isYouTubeConfigured is false and search returns [] without network", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    expect(isYouTubeConfigured()).toBe(false);
    await expect(searchYouTube("ইউটিউবে গান খুঁজে দাও", "bn")).resolves.toEqual(
      []
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("grounding gives honest context + demo note, no fake results", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "");
    const grounding = await groundingFor("ক্রিকেটের ভিডিও দাও");
    expect(grounding.results).toEqual([]);
    expect(grounding.context).toContain("চালু হয়নি");
    expect(grounding.demoNote).toContain("চালু হয়নি");
  });

  it("admin toggle off also stays honest", async () => {
    updatePlatformSettings({ features: { youtubeSearch: false } });
    expect(getPlatformSettings().features.youtubeSearch).toBe(false);
    const grounding = await groundingFor("find a video about Dhaka");
    expect(grounding.results).toEqual([]);
    expect(grounding.context).toContain("not enabled");
  });
});

describe("oEmbed link info (no key needed)", () => {
  it("returns title/channel and records usage via grounding", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      new Response(
        JSON.stringify({ title: "Test Video", author_name: "Test Channel" }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );
    const info = await fetchYouTubeLinkInfo("dQw4w9WgXcQ", "bn");
    expect(info?.title).toBe("Test Video");
    expect(info?.snippet).toContain("চ্যানেল: Test Channel");

    clearYouTubeCacheForTests();
    const grounding = await groundingFor(
      "এই ভিডিওটা সম্পর্কে বলো https://youtu.be/dQw4w9WgXcQ"
    );
    expect(grounding.results).toHaveLength(1);
    expect(grounding.context).toContain("Test Video");
    const row = getUsageOverview().rows.find(r => r.key === "youtubeSearch");
    expect(row?.success).toBe(1);
  });

  it("unavailable video returns null, never throws", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("not found", { status: 404 })
    );
    await expect(fetchYouTubeLinkInfo("dQw4w9WgXcQ", "en")).resolves.toBeNull();
  });
});

describe("API search with a key (mocked)", () => {
  it("calls Data API with BD region + language, caches repeat", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "test-key-not-real");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [
            {
              id: { videoId: "dQw4w9WgXcQ" },
              snippet: {
                title: "গান",
                channelTitle: "Channel",
                publishedAt: "2026-01-01T00:00:00Z",
                description: "",
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );
    const first = await searchYouTube("ইউটিউবে গান খুঁজে দাও", "bn");
    expect(first).toHaveLength(1);
    const calledUrl = String(fetchSpy.mock.calls[0][0]);
    expect(calledUrl).toContain("googleapis.com/youtube/v3/search");
    expect(calledUrl).toContain("regionCode=BD");
    expect(calledUrl).toContain("relevanceLanguage=bn");
    expect(calledUrl).toContain("type=video");
    const second = await searchYouTube("ইউটিউবে গান খুঁজে দাও", "bn");
    expect(second).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1); // cache
  });
});
