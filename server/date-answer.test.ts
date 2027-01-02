import { describe, expect, it } from "vitest";
import { dateTimeAnswer } from "./dateAnswer.js";
import {
  appendSources,
  formatSourcesBlock,
  stripModelSourcesBlock,
  toSourceItems,
  type WebSearchResult,
} from "./webSearch.js";

// 2027-01-02 18:25 in Dhaka (UTC+6), a Saturday.
const NOW = new Date("2027-01-02T12:25:00Z");

describe("deterministic date/time answers", () => {
  it("answers today's date in Bangla with Bangla digits", () => {
    expect(dateTimeAnswer("আজকের তারিখ কত?", NOW)).toBe(
      "আজ শনিবার, ২ জানুয়ারি ২০২৭।"
    );
    expect(dateTimeAnswer("আজ কত তারিখ", NOW)).toContain("২ জানুয়ারি ২০২৭");
  });

  it("answers the current day and time in Bangla", () => {
    expect(dateTimeAnswer("আজ কী বার?", NOW)).toContain("শনিবার");
    expect(dateTimeAnswer("এখন কয়টা বাজে?", NOW)).toBe(
      "এখন ঢাকায় সন্ধ্যা ৬টা ২৫ মিনিট।"
    );
    expect(dateTimeAnswer("আজকের তারিখ আর এখন কয়টা বাজে?", NOW)).toBe(
      "আজ শনিবার, ২ জানুয়ারি ২০২৭। এখন ঢাকায় সন্ধ্যা ৬টা ২৫ মিনিট।"
    );
  });

  it("answers in English", () => {
    expect(dateTimeAnswer("What is today's date?", NOW)).toBe(
      "Today is Saturday, 2 January 2027."
    );
    expect(dateTimeAnswer("What day is it today?", NOW)).toContain("Saturday");
    expect(dateTimeAnswer("What time is it now?", NOW)).toBe(
      "It's currently 6:25 PM in Dhaka (Asia/Dhaka)."
    );
  });

  it("does not hijack other date questions", () => {
    expect(dateTimeAnswer("আমার জন্মদিনের তারিখ কত?", NOW)).toBeNull();
    expect(dateTimeAnswer("পরীক্ষার তারিখ কত?", NOW)).toBeNull();
    expect(dateTimeAnswer("আগামীকালের তারিখ কত?", NOW)).toBeNull();
    expect(dateTimeAnswer("When is your birthday?", NOW)).toBeNull();
    expect(dateTimeAnswer("ঢাকা সম্পর্কে বলো", NOW)).toBeNull();
    expect(
      dateTimeAnswer(
        "আজকের তারিখ অনুযায়ী আমার বয়স হিসাব করে বিস্তারিত ব্যাখ্যা দাও এবং একটি পরিকল্পনা বানাও",
        NOW
      )
    ).toBeNull();
  });
});

const result = (title: string, url: string): WebSearchResult => ({
  title,
  url,
  snippet: "snippet",
  source: "Wikipedia",
});

describe("server-side sources block", () => {
  it("formats Bangla and English blocks, max 5, deduped", () => {
    const results = [
      result("জাতীয় সংসদ ভবন", "https://bn.wikipedia.org/wiki/জাতীয়_সংসদ_ভবন"),
      result("Duplicate", "https://bn.wikipedia.org/wiki/জাতীয়_সংসদ_ভবন"),
      result("ঢাকা", "https://bn.wikipedia.org/wiki/ঢাকা"),
      result("বাংলাদেশ", "https://bn.wikipedia.org/wiki/বাংলাদেশ"),
      result("Extra", "https://example.com/extra"),
    ];
    const bn = formatSourcesBlock(results, "bn");
    expect(bn).toContain("\n\nসূত্র:\n");
    expect(bn).toContain(
      "- [জাতীয় সংসদ ভবন](https://bn.wikipedia.org/wiki/জাতীয়_সংসদ_ভবন)"
    );
    expect(bn.match(/^- \[/gm)).toHaveLength(4);
    expect(bn).not.toContain("Duplicate");
    expect(bn).toContain("Extra");
    expect(formatSourcesBlock(results, "en")).toContain("\n\nSources:\n");
  });

  it("YouTube results keep all 5 video links", () => {
    const videos: WebSearchResult[] = Array.from({ length: 5 }, (_, i) => ({
      title: `ভিডিও ${i + 1}`,
      url: `https://www.youtube.com/watch?v=video${i}000000`.slice(0, 43),
      snippet: "চ্যানেল: X",
      source: "YouTube",
    }));
    const bn = formatSourcesBlock(videos, "bn");
    expect(bn.match(/^- \[/gm)).toHaveLength(5);
    for (const v of videos) expect(bn).toContain(`(${v.url})`);
  });

  it("no results means no block and no own-knowledge line", () => {
    expect(formatSourcesBlock([], "bn")).toBe("");
    expect(appendSources("উত্তর।", [], "bn")).toBe("উত্তর।");
    expect(appendSources("উত্তর।\n\nসূত্র: নিজস্ব জ্ঞান", [], "bn")).toBe("উত্তর।");
  });

  it("strips a model-written sources block before appending the real one", () => {
    const modelText =
      "সংসদ ভবন ঢাকায় অবস্থিত।\n\nসূত্র: নিজস্ব জ্ঞান";
    const final = appendSources(
      modelText,
      [result("জাতীয় সংসদ ভবন", "https://bn.wikipedia.org/wiki/x")],
      "bn"
    );
    expect(final).not.toContain("নিজস্ব জ্ঞান");
    expect(final.match(/সূত্র:/g)).toHaveLength(1);
    expect(final).toContain("- [জাতীয় সংসদ ভবন](https://bn.wikipedia.org/wiki/x)");

    expect(
      stripModelSourcesBlock("Answer.\n\nSources:\n- [Fake](https://x.example)")
    ).toBe("Answer.");
    // A সূত্র mention mid-answer is not a trailing block.
    expect(stripModelSourcesBlock("সূত্র: বইটি ভালো। আরও কথা।")).toBe(
      "সূত্র: বইটি ভালো। আরও কথা।"
    );
  });

  it("toSourceItems carries title/source/snippet/date for cards", () => {
    const items = toSourceItems([
      {
        title: "খবরের শিরোনাম",
        url: "https://www.prothomalo.com/bangladesh/x",
        snippet: "(2027-01-02) ছোট বর্ণনা",
        source: "প্রথম আলো",
        date: "2027-01-02",
      },
      {
        title: "Dup",
        url: "https://www.prothomalo.com/bangladesh/x",
        snippet: "",
        source: "প্রথম আলো",
      },
    ]);
    expect(items).toHaveLength(1);
    expect(items[0]).toEqual({
      title: "খবরের শিরোনাম",
      url: "https://www.prothomalo.com/bangladesh/x",
      source: "প্রথম আলো",
      snippet: "ছোট বর্ণনা",
      date: "2027-01-02",
    });
  });

  it("persisted block carries structured sources for card reload", () => {
    const final = appendSources(
      "উত্তর।",
      [
        {
          title: "ঢাকা",
          url: "https://bn.wikipedia.org/wiki/ঢাকা",
          snippet: "রাজধানী",
          source: "বাংলা উইকিপিডিয়া",
        },
      ],
      "bn"
    );
    const comment = final.match(/<!--fidarar-sources:([A-Za-z0-9+/=]+)-->/);
    expect(comment).not.toBeNull();
    const items = JSON.parse(
      Buffer.from(comment![1], "base64").toString("utf8")
    );
    expect(items[0].source).toBe("বাংলা উইকিপিডিয়া");
    expect(items[0].snippet).toBe("রাজধানী");
    // History fed back to the model has no sources block/comment.
    expect(stripModelSourcesBlock(final)).toBe("উত্তর।");
  });
});
