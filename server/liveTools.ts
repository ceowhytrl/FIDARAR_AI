/**
 * Free live tools for chat grounding — no API keys anywhere:
 * weather (Open-Meteo), currency rates (open.er-api.com),
 * prayer times (Aladhan) and an exact server-side calculator.
 *
 * Each tool answers deterministically from real data (the model
 * never guesses a temperature, a rate, a prayer time or a sum).
 * Every network call has a short timeout and a small cache; on
 * failure the tool returns null and chat continues normally.
 */

import type { WebSearchResult } from "./webSearch.js";

export type LiveToolKind = "weather" | "currency" | "prayer" | "calculator";

export interface LiveToolAnswer {
  kind: LiveToolKind;
  /** Ready-to-send answer in the user's language. */
  answer: string;
  /** Source behind the data, for the server সূত্র block. */
  results: WebSearchResult[];
}

const TIMEOUT_MS = 3_500;
const cache = new Map<string, { at: number; value: unknown }>();

async function fetchJsonCached(
  url: string,
  ttlMs: number
): Promise<unknown | null> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "user-agent": "FIDARAR-AI/1.0 (WHYTRL; +https://fidararai.vercel.app)",
        accept: "application/json",
      },
    });
    if (!res.ok) return null;
    const value = await res.json();
    cache.set(url, { at: Date.now(), value });
    if (cache.size > 200) cache.delete(cache.keys().next().value as string);
    return value;
  } catch {
    return null;
  }
}

export function clearLiveToolsCacheForTests() {
  cache.clear();
}

// ---------- shared helpers ----------

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
export function bnDigits(value: string | number): string {
  return String(value).replace(/\d/g, d => BN_DIGITS[Number(d)]);
}
export function latinDigits(text: string): string {
  return text.replace(/[০-৯]/g, d => String(BN_DIGITS.indexOf(d)));
}
function num(value: number, language: "en" | "bn", digits = 0): string {
  const s = value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return language === "bn" ? bnDigits(s) : s;
}

/** Bangladeshi cities users ask about, Bangla + English spellings. */
const CITIES: Array<{ bn: string; en: string; lat: number; lon: number }> = [
  { bn: "ঢাকা", en: "Dhaka", lat: 23.7104, lon: 90.4074 },
  { bn: "চট্টগ্রাম", en: "Chattogram", lat: 22.3569, lon: 91.7832 },
  { bn: "খুলনা", en: "Khulna", lat: 22.8456, lon: 89.5403 },
  { bn: "রাজশাহী", en: "Rajshahi", lat: 24.3745, lon: 88.6042 },
  { bn: "সিলেট", en: "Sylhet", lat: 24.9045, lon: 91.8699 },
  { bn: "বরিশাল", en: "Barishal", lat: 22.701, lon: 90.3535 },
  { bn: "রংপুর", en: "Rangpur", lat: 25.7439, lon: 89.2752 },
  { bn: "ময়মনসিংহ", en: "Mymensingh", lat: 24.7471, lon: 90.4203 },
  { bn: "কুমিল্লা", en: "Cumilla", lat: 23.4607, lon: 91.1809 },
  { bn: "নারায়ণগঞ্জ", en: "Narayanganj", lat: 23.6238, lon: 90.5 },
  { bn: "গাজীপুর", en: "Gazipur", lat: 23.9999, lon: 90.4203 },
  { bn: "কক্সবাজার", en: "Cox's Bazar", lat: 21.4272, lon: 92.0058 },
  { bn: "যশোর", en: "Jashore", lat: 23.1664, lon: 89.2081 },
  { bn: "বগুড়া", en: "Bogura", lat: 24.8465, lon: 89.3776 },
  { bn: "দিনাজপুর", en: "Dinajpur", lat: 25.6279, lon: 88.6332 },
  { bn: "টাঙ্গাইল", en: "Tangail", lat: 24.2513, lon: 89.9167 },
];

function findCity(message: string) {
  const lower = message.toLowerCase();
  return (
    CITIES.find(
      c =>
        message.includes(c.bn) ||
        new RegExp(`\\b${c.en.replace(/'/g, "'?")}\\b`, "i").test(lower) ||
        (c.en === "Chattogram" && /\bchittagong\b/i.test(lower)) ||
        (c.en === "Cumilla" && /\bcomilla\b/i.test(lower)) ||
        (c.en === "Barishal" && /\bbarisal\b/i.test(lower)) ||
        (c.en === "Jashore" && /\bjessore\b/i.test(lower)) ||
        (c.en === "Bogura" && /\bbogra\b/i.test(lower))
    ) ?? null
  );
}

// ---------- trigger detection ----------

const WEATHER_RE =
  /(আবহাওয়া|আবহাওয়া|তাপমাত্রা|বৃষ্টি হবে|বৃষ্টি হতে পারে|রোদ উঠবে|গরম কেমন|ঠান্ডা কেমন|weather|temperature|rain today|will it rain|forecast)/i;
const PRAYER_RE =
  /(নামাজের সময়|নামাজের সময়|নামাজ কয়টায়|নামাজ কয়টায়|ফজর|যোহর|জোহর|আসর|মাগরিব|এশা|ইশা|prayer time|salah time|fajr|dhuhr|asr|maghrib|isha)/i;
const CURRENCY_RE =
  /(ডলার|টাকা|রিয়াল|রিয়াল|পাউন্ড|ইউরো|রুপি|দিনার|দিরহাম|usd|bdt|eur|gbp|inr|sar|aed|kwd|exchange rate|currency|বিনিময় হার|বিনিময় হার)/i;

export function detectLiveTool(message: string): LiveToolKind | null {
  const text = message.trim();
  if (text.length === 0 || text.length > 160) return null;
  if (PRAYER_RE.test(text) && /(সময়|সময়|কয়টায়|কয়টায়|time|কখন)/i.test(text))
    return "prayer";
  if (WEATHER_RE.test(text)) return "weather";
  // "৫০০০ টাকার ১০% কত" is a calculation, not a currency rate.
  if (/(%|শতকরা|পারসেন্ট)/.test(text) && parseCalculation(text) !== null)
    return "calculator";
  if (isCurrencyQuestion(text)) return "currency";
  if (parseCalculation(text) !== null) return "calculator";
  return null;
}

function isCurrencyQuestion(text: string): boolean {
  if (!CURRENCY_RE.test(text)) return false;
  // Must look like a rate/conversion ask, not just mention money.
  return /(কত|দাম|রেট|হার|rate|how much|to|in|=|convert|বিনিময়|বিনিময়)/i.test(
    text
  );
}

// ---------- weather (Open-Meteo, no key) ----------

const WEATHER_CODES: Record<number, { bn: string; en: string }> = {
  0: { bn: "পরিষ্কার আকাশ", en: "clear sky" },
  1: { bn: "প্রায় পরিষ্কার", en: "mostly clear" },
  2: { bn: "আংশিক মেঘলা", en: "partly cloudy" },
  3: { bn: "মেঘলা", en: "overcast" },
  45: { bn: "কুয়াশা", en: "fog" },
  48: { bn: "কুয়াশা", en: "fog" },
  51: { bn: "হালকা গুঁড়ি বৃষ্টি", en: "light drizzle" },
  53: { bn: "গুঁড়ি বৃষ্টি", en: "drizzle" },
  55: { bn: "গুঁড়ি বৃষ্টি", en: "drizzle" },
  61: { bn: "হালকা বৃষ্টি", en: "light rain" },
  63: { bn: "বৃষ্টি", en: "rain" },
  65: { bn: "ভারী বৃষ্টি", en: "heavy rain" },
  80: { bn: "হালকা বৃষ্টির ঝাপটা", en: "light showers" },
  81: { bn: "বৃষ্টির ঝাপটা", en: "showers" },
  82: { bn: "ভারী বৃষ্টির ঝাপটা", en: "heavy showers" },
  95: { bn: "বজ্রসহ বৃষ্টি", en: "thunderstorm" },
  96: { bn: "বজ্রসহ বৃষ্টি", en: "thunderstorm" },
  99: { bn: "বজ্রসহ বৃষ্টি", en: "thunderstorm" },
};

export interface WeatherData {
  placeBn: string;
  placeEn: string;
  assumed: boolean;
  temp: number;
  feelsLike: number;
  humidity: number;
  code: number;
  windKmh: number;
  maxTemp: number;
  minTemp: number;
  rainChance: number | null;
}

export function parseWeather(
  data: unknown,
  place: { bn: string; en: string },
  assumed: boolean
): WeatherData | null {
  const d = data as {
    current?: Record<string, number>;
    daily?: Record<string, Array<number | null>>;
  };
  if (!d?.current || typeof d.current.temperature_2m !== "number") return null;
  return {
    placeBn: place.bn,
    placeEn: place.en,
    assumed,
    temp: d.current.temperature_2m,
    feelsLike: d.current.apparent_temperature ?? d.current.temperature_2m,
    humidity: d.current.relative_humidity_2m ?? 0,
    code: d.current.weather_code ?? 0,
    windKmh: d.current.wind_speed_10m ?? 0,
    maxTemp: d.daily?.temperature_2m_max?.[0] ?? d.current.temperature_2m,
    minTemp: d.daily?.temperature_2m_min?.[0] ?? d.current.temperature_2m,
    rainChance: d.daily?.precipitation_probability_max?.[0] ?? null,
  };
}

async function weatherAnswer(
  message: string,
  language: "en" | "bn"
): Promise<LiveToolAnswer | null> {
  const found = findCity(message);
  const city = found ?? CITIES[0]; // Dhaka default
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}` +
    `&longitude=${city.lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
    `&timezone=Asia%2FDhaka&forecast_days=1`;
  const data = await fetchJsonCached(url, 15 * 60 * 1000);
  const w = parseWeather(data, city, !found);
  if (!w) return null;
  const cond = WEATHER_CODES[w.code] ?? { bn: "—", en: "—" };
  const rain =
    w.rainChance === null
      ? ""
      : language === "bn"
        ? ` আজ বৃষ্টির সম্ভাবনা ${num(w.rainChance, language)}%।`
        : ` Chance of rain today: ${num(w.rainChance, language)}%.`;
  const answer =
    language === "bn"
      ? `${w.assumed ? "জায়গা বলোনি, তাই ঢাকারটা দিলাম। " : ""}${w.placeBn} — এখন ${num(Math.round(w.temp), language)}°C, ${cond.bn} (অনুভূত ${num(Math.round(w.feelsLike), language)}°C, আর্দ্রতা ${num(w.humidity, language)}%)। আজ সর্বোচ্চ ${num(Math.round(w.maxTemp), language)}°C, সর্বনিম্ন ${num(Math.round(w.minTemp), language)}°C।${rain}`
      : `${w.assumed ? "No place mentioned, so here is Dhaka. " : ""}It's ${num(Math.round(w.temp), language)}°C in ${w.placeEn} now, ${cond.en} (feels like ${num(Math.round(w.feelsLike), language)}°C, humidity ${num(w.humidity, language)}%). Today's high ${num(Math.round(w.maxTemp), language)}°C, low ${num(Math.round(w.minTemp), language)}°C.${rain}`;
  return {
    kind: "weather",
    answer,
    results: [
      {
        title: language === "bn" ? "Open-Meteo আবহাওয়া" : "Open-Meteo weather",
        snippet: answer,
        url: "https://open-meteo.com/",
        source: "Open-Meteo",
      },
    ],
  };
}

// ---------- currency (open.er-api.com, no key) ----------

const CURRENCIES: Array<{ code: string; bn: string; en: string; re: RegExp }> =
  [
    { code: "USD", bn: "ডলার", en: "US dollar", re: /(ডলার|usd|dollar)/i },
    { code: "BDT", bn: "টাকা", en: "taka", re: /(টাকা|bdt|taka)/i },
    { code: "EUR", bn: "ইউরো", en: "euro", re: /(ইউরো|eur|euro)/i },
    { code: "GBP", bn: "পাউন্ড", en: "pound", re: /(পাউন্ড|gbp|pound)/i },
    { code: "INR", bn: "রুপি", en: "rupee", re: /(রুপি|inr|rupee)/i },
    { code: "SAR", bn: "সৌদি রিয়াল", en: "Saudi riyal", re: /(রিয়াল|রিয়াল|sar|riyal)/i },
    { code: "AED", bn: "দিরহাম", en: "dirham", re: /(দিরহাম|aed|dirham)/i },
    { code: "KWD", bn: "কুয়েতি দিনার", en: "Kuwaiti dinar", re: /(দিনার|kwd|dinar)/i },
    { code: "MYR", bn: "রিঙ্গিত", en: "ringgit", re: /(রিঙ্গিত|myr|ringgit)/i },
    { code: "SGD", bn: "সিঙ্গাপুর ডলার", en: "Singapore dollar", re: /(sgd)/i },
  ];

export function parseCurrencyAsk(message: string): {
  amount: number;
  from: string;
  to: string;
} | null {
  const text = latinDigits(message);
  const mentions = CURRENCIES.filter(c => c.re.test(text)).sort(
    (a, b) =>
      text.search(a.re) - text.search(b.re)
  );
  if (mentions.length === 0) return null;
  const amountMatch = text.match(/(\d[\d,]*(?:\.\d+)?)/);
  const amount = amountMatch
    ? Number(amountMatch[1].replace(/,/g, ""))
    : 1;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  let from = mentions[0].code;
  let to = mentions[1]?.code ?? (from === "BDT" ? "USD" : "BDT");
  if (from === to) to = from === "BDT" ? "USD" : "BDT";
  // "কত টাকা" style: the asked-for currency is the target even if
  // it was mentioned first ("টাকায় ১ ডলার কত").
  void from;
  return { amount, from, to };
}

async function currencyAnswer(
  message: string,
  language: "en" | "bn"
): Promise<LiveToolAnswer | null> {
  const ask = parseCurrencyAsk(message);
  if (!ask) return null;
  const data = (await fetchJsonCached(
    `https://open.er-api.com/v6/latest/${ask.from}`,
    60 * 60 * 1000
  )) as {
    result?: string;
    rates?: Record<string, number>;
    time_last_update_utc?: string;
  } | null;
  const rate = data?.rates?.[ask.to];
  if (!data || data.result !== "success" || typeof rate !== "number")
    return null;
  const converted = ask.amount * rate;
  const fromName = CURRENCIES.find(c => c.code === ask.from);
  const toName = CURRENCIES.find(c => c.code === ask.to);
  const date = (data.time_last_update_utc ?? "").replace(
    /^\w{3}, (\d{2}) (\w{3}) (\d{4}).*$/,
    "$1 $2 $3"
  );
  const perUnit =
    ask.amount === 1
      ? ""
      : language === "bn"
        ? ` (১ ${fromName?.bn ?? ask.from} = ${num(rate, language, 2)} ${toName?.bn ?? ask.to})`
        : ` (1 ${ask.from} = ${num(rate, language, 2)} ${ask.to})`;
  const answer =
    language === "bn"
      ? `${num(ask.amount, language, ask.amount % 1 ? 2 : 0)} ${fromName?.bn ?? ask.from} = ${num(converted, language, 2)} ${toName?.bn ?? ask.to}${perUnit}। হার হালনাগাদ: ${bnDigits(date)}।`
      : `${num(ask.amount, language, ask.amount % 1 ? 2 : 0)} ${ask.from} = ${num(converted, language, 2)} ${ask.to}${perUnit}. Rate updated ${date}.`;
  return {
    kind: "currency",
    answer,
    results: [
      {
        title:
          language === "bn" ? "মুদ্রা বিনিময় হার" : "Currency exchange rates",
        snippet: answer,
        url: "https://www.exchangerate-api.com/",
        source: "ExchangeRate-API",
      },
    ],
  };
}

// ---------- prayer times (Aladhan, no key) ----------

const PRAYERS: Array<{ key: string; bn: string; en: string }> = [
  { key: "Fajr", bn: "ফজর", en: "Fajr" },
  { key: "Sunrise", bn: "সূর্যোদয়", en: "Sunrise" },
  { key: "Dhuhr", bn: "যোহর", en: "Dhuhr" },
  { key: "Asr", bn: "আসর", en: "Asr" },
  { key: "Maghrib", bn: "মাগরিব", en: "Maghrib" },
  { key: "Isha", bn: "এশা", en: "Isha" },
];

function to12h(hhmm: string, language: "en" | "bn"): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const period =
    language === "bn"
      ? h < 4
        ? "রাত"
        : h < 12
          ? "সকাল"
          : h < 15
            ? "দুপুর"
            : h < 18
              ? "বিকেল"
              : h < 20
                ? "সন্ধ্যা"
                : "রাত"
      : h < 12
        ? "AM"
        : "PM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  const time = `${hour12}:${String(m).padStart(2, "0")}`;
  return language === "bn"
    ? `${period} ${bnDigits(time)}`
    : `${time} ${period}`;
}

export function parsePrayerTimes(
  data: unknown
): Record<string, string> | null {
  const timings = (data as { data?: { timings?: Record<string, string> } })
    ?.data?.timings;
  if (!timings || !timings.Fajr || !timings.Maghrib) return null;
  return timings;
}

async function prayerAnswer(
  message: string,
  language: "en" | "bn"
): Promise<LiveToolAnswer | null> {
  const found = findCity(message);
  const city = found ?? CITIES[0];
  const today = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
    .format(new Date())
    .replace(/\//g, "-");
  // method=1 (Karachi) + school=1 (Hanafi Asr) — the convention
  // commonly used in Bangladesh.
  const url =
    `https://api.aladhan.com/v1/timings/${today}` +
    `?latitude=${city.lat}&longitude=${city.lon}&method=1&school=1`;
  const data = await fetchJsonCached(url, 6 * 60 * 60 * 1000);
  const timings = parsePrayerTimes(data);
  if (!timings) return null;

  // Asked about one prayer specifically?
  const single = PRAYERS.find(p =>
    new RegExp(`(${p.bn}|${p.en})`, "i").test(message)
  );
  const place = language === "bn" ? city.bn : city.en;
  const assumedNote =
    !found && language === "bn"
      ? "জায়গা বলোনি, তাই ঢাকারটা দিলাম। "
      : !found
        ? "No place mentioned, so here is Dhaka. "
        : "";
  const answer =
    single && single.key !== "Sunrise"
      ? language === "bn"
        ? `${assumedNote}আজ ${place} — ${single.bn} ${to12h(timings[single.key], language)}।`
        : `${assumedNote}${single.en} in ${place} today is at ${to12h(timings[single.key], language)}.`
      : language === "bn"
        ? `${assumedNote}আজ ${place} — নামাজের সময় (হানাফি পদ্ধতি):\n${PRAYERS.map(p => `• ${p.bn}: ${to12h(timings[p.key], language)}`).join("\n")}`
        : `${assumedNote}Today's prayer times in ${place} (Hanafi method):\n${PRAYERS.map(p => `• ${p.en}: ${to12h(timings[p.key], language)}`).join("\n")}`;
  return {
    kind: "prayer",
    answer,
    results: [
      {
        title: language === "bn" ? "নামাজের সময় (Aladhan)" : "Prayer times (Aladhan)",
        snippet: answer,
        url: "https://aladhan.com/prayer-times-api",
        source: "Aladhan",
      },
    ],
  };
}

// ---------- calculator (exact, server-side) ----------

/**
 * Parse a simple arithmetic ask. Returns the exact result, or
 * null when the message is not a plain calculation (word problems
 * stay with the model). Supports + - * / % parentheses, Bangla
 * digits and যোগ/বিয়োগ/গুণ/ভাগ, "X এর Y%" / "Y% of X".
 */
export function parseCalculation(
  message: string
): { expression: string; result: number } | null {
  let text = latinDigits(message.trim());
  if (text.length === 0 || text.length > 120) return null;

  // Percent-of forms first.
  const pctBn = text.match(
    /(\d[\d,]*(?:\.\d+)?)\s*(?:এর|টাকার)\s*(\d+(?:\.\d+)?)\s*(?:%|শতকরা|পারসেন্ট)/
  );
  const pctEn = text.match(/(\d+(?:\.\d+)?)\s*%\s*of\s*(\d[\d,]*(?:\.\d+)?)/i);
  if (pctBn && /(শতকরা|%|পারসেন্ট|কত)/.test(text)) {
    const base = Number(pctBn[1].replace(/,/g, ""));
    const pct = Number(pctBn[2]);
    return {
      expression: `${pct}% of ${base}`,
      result: (base * pct) / 100,
    };
  }
  if (pctEn) {
    const pct = Number(pctEn[1]);
    const base = Number(pctEn[2].replace(/,/g, ""));
    return { expression: `${pct}% of ${base}`, result: (base * pct) / 100 };
  }

  text = text
    .replace(/যোগ/g, "+")
    .replace(/বিয়োগ|বিয়োগ/g, "-")
    .replace(/গুণ/g, "*")
    .replace(/ভাগ/g, "/")
    .replace(/[×xX]/g, "*")
    .replace(/÷/g, "/")
    .replace(/,/g, "")
    .replace(
      /(হিসাব করো|হিসাব করে দাও|কত হবে|কত হয়|কত হয়|কত|calculate|what is|equals?|=|\?|।)/gi,
      " "
    )
    .trim();
  // Only digits, operators, parentheses, dots, percent, spaces.
  if (!/^[\d\s+\-*/().%]+$/.test(text)) return null;
  if (!/\d/.test(text) || !/[+\-*/%]/.test(text)) return null;
  const result = evaluate(text);
  if (result === null || !Number.isFinite(result)) return null;
  return { expression: text.replace(/\s+/g, " ").trim(), result };
}

/** Recursive-descent evaluator: + - * / %, parentheses, unary -. */
function evaluate(input: string): number | null {
  let pos = 0;
  const peek = () => input[pos];
  const skip = () => {
    while (input[pos] === " ") pos++;
  };
  function parseExpr(): number | null {
    let value = parseTerm();
    if (value === null) return null;
    for (;;) {
      skip();
      if (peek() === "+" || peek() === "-") {
        const op = input[pos++];
        const rhs = parseTerm();
        if (rhs === null) return null;
        value = op === "+" ? value + rhs : value - rhs;
      } else return value;
    }
  }
  function parseTerm(): number | null {
    let value = parseFactor();
    if (value === null) return null;
    for (;;) {
      skip();
      if (peek() === "*" || peek() === "/") {
        const op = input[pos++];
        const rhs = parseFactor();
        if (rhs === null || (op === "/" && rhs === 0)) return null;
        value = op === "*" ? value * rhs : value / rhs;
      } else return value;
    }
  }
  function parseFactor(): number | null {
    skip();
    if (peek() === "-") {
      pos++;
      const v = parseFactor();
      return v === null ? null : -v;
    }
    if (peek() === "(") {
      pos++;
      const v = parseExpr();
      skip();
      if (v === null || peek() !== ")") return null;
      pos++;
      return applyPercent(v);
    }
    const match = input.slice(pos).match(/^\d+(?:\.\d+)?/);
    if (!match) return null;
    pos += match[0].length;
    return applyPercent(Number(match[0]));
  }
  function applyPercent(v: number): number {
    skip();
    if (peek() === "%") {
      pos++;
      return v / 100;
    }
    return v;
  }
  const value = parseExpr();
  skip();
  return value !== null && pos === input.length ? value : null;
}

function calculatorAnswer(
  message: string,
  language: "en" | "bn"
): LiveToolAnswer | null {
  const calc = parseCalculation(message);
  if (!calc) return null;
  const rounded =
    Math.abs(calc.result - Math.round(calc.result)) < 1e-9
      ? Math.round(calc.result)
      : Math.round(calc.result * 1e6) / 1e6;
  const expr =
    language === "bn" ? bnDigits(calc.expression) : calc.expression;
  const answer = `${expr} = ${num(rounded, language, Number.isInteger(rounded) ? 0 : 6).replace(/\.?0+$/, "")}`;
  return { kind: "calculator", answer, results: [] };
}

// ---------- entry point ----------

/**
 * Try the live tools for a message. Returns null when no tool
 * matches or the data could not be fetched — chat then continues
 * with normal grounding, never breaks.
 */
export async function liveToolAnswer(
  message: string,
  language: "en" | "bn"
): Promise<LiveToolAnswer | null> {
  const kind = detectLiveTool(message);
  if (!kind) return null;
  try {
    switch (kind) {
      case "weather":
        return await weatherAnswer(message, language);
      case "currency":
        return await currencyAnswer(message, language);
      case "prayer":
        return await prayerAnswer(message, language);
      case "calculator":
        return calculatorAnswer(message, language);
    }
  } catch {
    return null;
  }
}
