import { describe, expect, it } from "vitest";
import {
  detectLiveTool,
  liveToolAnswer,
  parseCalculation,
  parseCurrencyAsk,
  parsePrayerTimes,
  parseWeather,
} from "./liveTools.js";

describe("live tool triggers", () => {
  it("detects weather BN/EN", () => {
    expect(detectLiveTool("ঢাকার আবহাওয়া কেমন?")).toBe("weather");
    expect(detectLiveTool("আজ বৃষ্টি হবে কি?")).toBe("weather");
    expect(detectLiveTool("What is the weather in Sylhet?")).toBe("weather");
  });
  it("detects currency asks", () => {
    expect(detectLiveTool("১ ডলার কত টাকা?")).toBe("currency");
    expect(detectLiveTool("100 USD to BDT")).toBe("currency");
    expect(detectLiveTool("সৌদি রিয়ালের দাম কত?")).toBe("currency");
  });
  it("detects prayer times", () => {
    expect(detectLiveTool("আজকের নামাজের সময়")).toBe("prayer");
    expect(detectLiveTool("মাগরিব কয়টায়?")).toBe("prayer");
    expect(detectLiveTool("prayer time in Dhaka")).toBe("prayer");
  });
  it("detects plain calculations", () => {
    expect(detectLiveTool("২৫০ + ৩৭৫ কত?")).toBe("calculator");
    expect(detectLiveTool("500 এর 10% কত?")).toBe("calculator");
  });
  it("does not hijack normal questions", () => {
    expect(detectLiveTool("বাংলাদেশের রাজধানী কোথায়?")).toBeNull();
    expect(detectLiveTool("একটা কবিতা লেখো")).toBeNull();
    expect(detectLiveTool("টাকা দিয়ে ব্যবসা শুরু করব কীভাবে?")).toBeNull();
    expect(detectLiveTool("নামাজের গুরুত্ব সম্পর্কে বলো")).toBeNull();
  });
});

describe("calculator", () => {
  it("adds Bangla digits exactly", () => {
    expect(parseCalculation("২৫০ + ৩৭৫")?.result).toBe(625);
  });
  it("respects precedence and parentheses", () => {
    expect(parseCalculation("2 + 3 * 4")?.result).toBe(14);
    expect(parseCalculation("(2 + 3) * 4")?.result).toBe(20);
  });
  it("handles Bangla operation words", () => {
    expect(parseCalculation("১০০ ভাগ ৪")?.result).toBe(25);
    expect(parseCalculation("১২ গুণ ৫")?.result).toBe(60);
  });
  it("handles percent-of both languages", () => {
    expect(parseCalculation("৫০০ এর ১০% কত?")?.result).toBe(50);
    expect(parseCalculation("10% of 500")?.result).toBe(50);
  });
  it("rejects word problems and division by zero", () => {
    expect(parseCalculation("রহিমের কাছে ৫টা আম আছে")).toBeNull();
    expect(parseCalculation("10 / 0")).toBeNull();
  });
  it("answers directly in Bangla digits", async () => {
    const answer = await liveToolAnswer("২৫০ + ৩৭৫ কত?", "bn");
    expect(answer?.answer).toContain("৬২৫");
  });
});

describe("parsers", () => {
  it("parses Open-Meteo weather", () => {
    const w = parseWeather(
      {
        current: {
          temperature_2m: 19.1,
          apparent_temperature: 20.1,
          relative_humidity_2m: 82,
          weather_code: 0,
          wind_speed_10m: 7.4,
        },
        daily: {
          temperature_2m_max: [27.5],
          temperature_2m_min: [16.2],
          precipitation_probability_max: [10],
        },
      },
      { bn: "ঢাকা", en: "Dhaka" },
      false
    );
    expect(w?.temp).toBe(19.1);
    expect(w?.maxTemp).toBe(27.5);
    expect(w?.rainChance).toBe(10);
  });
  it("parses currency asks", () => {
    expect(parseCurrencyAsk("১ ডলার কত টাকা?")).toEqual({
      amount: 1,
      from: "USD",
      to: "BDT",
    });
    expect(parseCurrencyAsk("100 USD to BDT")).toEqual({
      amount: 100,
      from: "USD",
      to: "BDT",
    });
    expect(parseCurrencyAsk("রিয়ালের দাম কত?")).toEqual({
      amount: 1,
      from: "SAR",
      to: "BDT",
    });
  });
  it("parses Aladhan prayer times", () => {
    const timings = parsePrayerTimes({
      data: { timings: { Fajr: "05:20", Maghrib: "17:24" } },
    });
    expect(timings?.Fajr).toBe("05:20");
    expect(parsePrayerTimes({ data: {} })).toBeNull();
  });
});
