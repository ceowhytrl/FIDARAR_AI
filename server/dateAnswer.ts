/**
 * Deterministic date / day / time answers.
 *
 * The model repeatedly guessed a wrong "today" (2024) despite the
 * system prompt, so questions about today's date, the current day
 * or the current time are answered by the server from the real
 * clock (Asia/Dhaka) — no model, no web search. Questions about
 * any other date (birthdays, exams, history, tomorrow…) are NOT
 * matched and go to the normal chat path.
 */

const EXCLUSIONS =
  /(জন্ম|birthday|আগামী|গতকাল|গত\s|tomorrow|yesterday|পরীক্ষা|exam|ঈদ|eid|ছুটি|holiday|মুক্তিযুদ্ধ|স্বাধীনতা|বিজয় দিবস|শহীদ|ইতিহাস|history|deadline|শেষ তারিখ|মেয়াদ|expiry|expire)/i;

const BN_DATE =
  /(আজকের\s*তারিখ|আজ\s*(কত|কী|কি)?\s*তারিখ|আজকে\s*(কত)?\s*তারিখ|বর্তমান\s*তারিখ|তারিখ\s*কত\s*[?।.]?\s*$)/;
const BN_DAY = /(আজ\s*(কী|কি|কোন)?\s*বার|আজকের\s*দিন|আজ\s*কী\s*দিন)/;
const BN_TIME =
  /(এখন\s*(কয়টা|কটা|কত)?\s*(বাজে|সময়)|বর্তমান\s*সময়|সময়\s*কত\s*[?।.]?\s*$|কয়টা\s*বাজে)/;

const EN_DATE =
  /\b(today'?s date|date today|current date|what('?s| is) the date|what date is (it|today))\b/i;
const EN_DAY =
  /\b(what day is (it|today)|today'?s day|which day is (it|today)|current day)\b/i;
const EN_TIME =
  /\b(what('?s| is) the (current )?time|current time|time now|what time is it)\b/i;

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
function toBnDigits(value: string | number): string {
  return String(value).replace(/\d/g, d => BN_DIGITS[Number(d)]);
}

function dhakaParts(now: Date) {
  const dateFmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts: Record<string, string> = {};
  for (const part of dateFmt.formatToParts(now)) {
    parts[part.type] = part.value;
  }
  const bnFmt = new Intl.DateTimeFormat("bn-BD", {
    timeZone: "Asia/Dhaka",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const bn: Record<string, string> = {};
  for (const part of bnFmt.formatToParts(now)) {
    bn[part.type] = part.value;
  }
  return { en: parts, bn };
}

function bnTime(now: Date, hour24: number, minute: number): string {
  const period =
    hour24 < 4
      ? "রাত"
      : hour24 < 6
        ? "ভোর"
        : hour24 < 12
          ? "সকাল"
          : hour24 < 15
            ? "দুপুর"
            : hour24 < 18
              ? "বিকেল"
              : hour24 < 20
                ? "সন্ধ্যা"
                : "রাত";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  void now;
  return minute === 0
    ? `${period} ${toBnDigits(hour12)}টা`
    : `${period} ${toBnDigits(hour12)}টা ${toBnDigits(minute)} মিনিট`;
}

/**
 * Returns the exact answer when the message only asks for today's
 * date / current day / current time, otherwise null.
 */
export function dateTimeAnswer(
  message: string,
  now: Date = new Date()
): string | null {
  const text = message.trim();
  // Long or compound messages are real questions for the model.
  if (text.length === 0 || text.length > 80) return null;
  if (EXCLUSIONS.test(text)) return null;

  const isBangla = /[\u0980-\u09FF]/.test(text);
  const wantsDate = isBangla ? BN_DATE.test(text) : EN_DATE.test(text);
  const wantsDay = isBangla ? BN_DAY.test(text) : EN_DAY.test(text);
  const wantsTime = isBangla ? BN_TIME.test(text) : EN_TIME.test(text);
  if (!wantsDate && !wantsDay && !wantsTime) return null;

  const { en, bn } = dhakaParts(now);
  const hour24 = Number(en.hour) % 24;
  const minute = Number(en.minute);

  if (isBangla) {
    const sentences: string[] = [];
    if (wantsDate || wantsDay) {
      sentences.push(
        `আজ ${bn.weekday}, ${bn.day} ${bn.month} ${bn.year}।`
      );
    }
    if (wantsTime) {
      sentences.push(`এখন ঢাকায় ${bnTime(now, hour24, minute)}।`);
    }
    return sentences.join(" ");
  }

  const sentences: string[] = [];
  if (wantsDate || wantsDay) {
    sentences.push(
      `Today is ${en.weekday}, ${en.day} ${en.month} ${en.year}.`
    );
  }
  if (wantsTime) {
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    const ampm = hour24 < 12 ? "AM" : "PM";
    sentences.push(
      `It's currently ${hour12}:${String(minute).padStart(2, "0")} ${ampm} in Dhaka (Asia/Dhaka).`
    );
  }
  return sentences.join(" ");
}
