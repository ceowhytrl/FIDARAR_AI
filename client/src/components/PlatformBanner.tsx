import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import { Megaphone, Wrench, X } from "lucide-react";

/**
 * Site-wide announcement / maintenance banner, controlled from the
 * Admin Panel. Text comes from /api/platform/status and never
 * contains provider names.
 */
export function PlatformBanner() {
  const { t, lang } = useLanguage();
  const [location] = useLocation();
  const [status, setStatus] = useState<{
    maintenance: boolean;
    announcement: { en: string; bn: string } | null;
  } | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/platform/status")
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (alive && data) setStatus(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [location]);

  if (!status || location.startsWith("/admin")) return null;

  if (status.maintenance) {
    return (
      <div
        role="alert"
        className="flex items-center justify-center gap-2 bg-amber-500 px-4 py-2.5 text-center text-sm font-medium text-black"
      >
        <Wrench className="h-4 w-4 shrink-0" />
        {t(
          "FIDARAR AI is briefly down for maintenance. Please try again in a little while.",
          "FIDARAR AI এখন রক্ষণাবেক্ষণের জন্য সাময়িক বন্ধ আছে। কিছুক্ষণ পরে আবার চেষ্টা করো।"
        )}
      </div>
    );
  }

  const text = status.announcement
    ? lang === "bn"
      ? status.announcement.bn || status.announcement.en
      : status.announcement.en || status.announcement.bn
    : "";
  if (!text || dismissed) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 bg-primary px-4 py-2.5 text-center text-sm font-medium text-primary-foreground"
    >
      <Megaphone className="h-4 w-4 shrink-0" />
      <span className="min-w-0 break-words">{text}</span>
      <button
        type="button"
        aria-label={t("Dismiss", "বন্ধ করো")}
        className="ml-1 shrink-0 rounded p-1"
        onClick={() => setDismissed(true)}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
