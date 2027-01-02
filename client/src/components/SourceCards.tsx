import React, { useState } from "react";
import { Globe } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

/** One source shown as a card under an answer (ChatGPT-style). */
export interface SourceItem {
  title: string;
  url: string;
  source: string;
  snippet?: string;
  date?: string;
}

const SITE_NAMES: Record<string, { en: string; bn: string }> = {
  "prothomalo.com": { en: "Prothom Alo", bn: "প্রথম আলো" },
  "bbc.com": { en: "BBC News", bn: "BBC বাংলা" },
  "bbc.co.uk": { en: "BBC News", bn: "BBC বাংলা" },
  "aljazeera.com": { en: "Al Jazeera", bn: "আল জাজিরা" },
  "wikipedia.org": { en: "Wikipedia", bn: "উইকিপিডিয়া" },
  "youtube.com": { en: "YouTube", bn: "YouTube" },
  "youtu.be": { en: "YouTube", bn: "YouTube" },
  "open-meteo.com": { en: "Open-Meteo", bn: "Open-Meteo" },
  "exchangerate-api.com": {
    en: "ExchangeRate-API",
    bn: "ExchangeRate-API",
  },
  "aladhan.com": { en: "Aladhan", bn: "Aladhan" },
  "duckduckgo.com": { en: "DuckDuckGo", bn: "DuckDuckGo" },
};

export function siteNameForUrl(url: string, lang: "en" | "bn"): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    for (const [domain, names] of Object.entries(SITE_NAMES)) {
      if (host === domain || host.endsWith(`.${domain}`)) return names[lang];
    }
    return host;
  } catch {
    return url;
  }
}

function decodeSourcesComment(encoded: string): SourceItem[] | null {
  try {
    const binary = atob(encoded);
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
    if (!Array.isArray(parsed)) return null;
    const items = parsed.filter(
      (item): item is SourceItem =>
        !!item &&
        typeof item === "object" &&
        typeof (item as SourceItem).title === "string" &&
        typeof (item as SourceItem).url === "string"
    );
    return items.length > 0 ? items : null;
  } catch {
    return null;
  }
}

/**
 * Split a stored assistant message into clean answer text and its
 * sources. New saved answers carry a structured comment; older
 * ones only have the markdown সূত্র/Sources link list — both
 * become cards, and the raw block never shows as text.
 */
export function parseMessageSources(content: string): {
  text: string;
  sources: SourceItem[];
} {
  let sources: SourceItem[] = [];
  let text = content;
  const comment = text.match(/<!--fidarar-sources:([A-Za-z0-9+/=]+)-->/);
  if (comment) {
    sources = decodeSourcesComment(comment[1]) ?? [];
    text = text.replace(comment[0], "");
  }
  const blockMatch = text.match(/\n\s*(সূত্র|Sources?)\s*:\s*\n([\s\S]*)$/i);
  if (blockMatch) {
    if (sources.length === 0) {
      const linkRe = /-\s*\[([^\]]+)\]\((https?:[^)\s]+)\)/g;
      let m: RegExpExecArray | null;
      while ((m = linkRe.exec(blockMatch[2])) !== null) {
        sources.push({
          title: m[1].trim(),
          url: m[2],
          source: siteNameForUrl(m[2], "en"),
        });
      }
    }
    // Only strip when the block really is a link list (or we already
    // have structured sources) — a সূত্র mention in prose stays.
    if (sources.length > 0) {
      text = text.slice(0, blockMatch.index).trimEnd();
    }
  }
  return { text: text.trimEnd(), sources };
}

const KNOWN_FAVICONS: Record<string, string> = {
  "wikipedia.org": "https://en.wikipedia.org/static/favicon/wikipedia.ico",
  "youtube.com": "https://www.youtube.com/favicon.ico",
  "youtu.be": "https://www.youtube.com/favicon.ico",
  "bbc.com": "https://www.bbc.com/favicon.ico",
  "bbc.co.uk": "https://www.bbc.com/favicon.ico",
};

function formatSourceDate(date: string, lang: "en" | "bn"): string {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

function SourceCard({ item }: { item: SourceItem }) {
  const { lang } = useLanguage();
  const [iconStep, setIconStep] = useState(0);
  let domain = "";
  try {
    domain = new URL(item.url).hostname;
  } catch {
    domain = "";
  }
  const siteName =
    item.source && item.source !== "YouTube"
      ? item.source
      : siteNameForUrl(item.url, lang);
  const letter = (siteName.trim()[0] ?? "?").toUpperCase();
  return (
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex min-h-14 items-start gap-3 rounded-xl border border-border bg-background/70 px-3.5 py-3 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted text-sm font-semibold text-muted-foreground">
        {domain && iconStep < 2 ? (
          <img
            src={
              iconStep === 0
                ? (Object.entries(KNOWN_FAVICONS).find(
                    ([d]) => domain === d || domain.endsWith(`.${d}`)
                  )?.[1] ?? `https://${domain}/favicon.ico`)
                : `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`
            }
            alt=""
            width={20}
            height={20}
            loading="lazy"
            className="h-5 w-5"
            onError={() => setIconStep(step => step + 1)}
          />
        ) : (
          letter
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-2 text-[13px] leading-snug text-muted-foreground">
          <span className="font-medium">{siteName}</span>
          {item.date && <span>{formatSourceDate(item.date, lang)}</span>}
        </span>
        <span
          className="mt-0.5 block text-[15px] font-medium leading-snug text-foreground sm:text-base"
          style={{
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
        >
          {item.title}
        </span>
        {item.snippet && (
          <span
            className="mt-1 block text-sm leading-snug text-muted-foreground"
            style={{
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {item.snippet}
          </span>
        )}
      </span>
    </a>
  );
}

/** "সূত্র / Sources" heading + source cards under an answer. */
export function SourceCards({ items }: { items: SourceItem[] }) {
  const { t } = useLanguage();
  if (items.length === 0) return null;
  return (
    <div className="mt-3">
      <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
        <Globe className="h-4 w-4 shrink-0" />
        {t("Sources", "সূত্র")}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {items.map(item => (
          <SourceCard key={item.url} item={item} />
        ))}
      </div>
    </div>
  );
}
