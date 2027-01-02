import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";
import { Loader2, Lock, LogOut, RefreshCw, ShieldCheck } from "lucide-react";

/**
 * Admin Panel — separate from the user site. No link to it exists in
 * the user chat, navigation or home page; it is reached only by
 * opening /admin directly. Login uses the ADMIN_PANEL_PASSWORD
 * server env var; provider names/models shown here come from the
 * server after login and are never in the public bundle.
 */

type ProviderRow = {
  id: string;
  name: string;
  model: string;
  configured: boolean;
  enabled: boolean;
  state: "not-configured" | "unknown" | "live" | "error";
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
};

type VariantRow = {
  id: string;
  name: string;
  comingSoon: boolean;
  isDefault: boolean;
  providerId: string | null;
  providerName: string | null;
  model: string | null;
  maxTokens: number;
};

type Overview = {
  providers: ProviderRow[];
  variants: VariantRow[];
  defaultVariant: string;
  recentErrors: Array<{
    at: string;
    providerName: string;
    detail: string;
  }>;
  platform: {
    ai: boolean;
    database: boolean;
    auth: boolean;
    payments: boolean;
    credits: boolean;
    youtubeSearch: boolean;
  };
  settingsStorage: "memory";
  checkedAt: string;
  settings: {
    maintenance: boolean;
    announcement: { enabled: boolean; en: string; bn: string };
    features: {
      websiteBuilder: boolean;
      aiAgent: boolean;
      multiAi: boolean;
      guestChat: boolean;
      webSearch: boolean;
      youtubeSearch: boolean;
    };
    guestRateLimitPer10Min: number;
  };
  usage: {
    countingSince: string;
    rows: Array<{
      key: string;
      total: number;
      today: number;
      success: number;
      failure: number;
      successRate: number | null;
      avgMs: number | null;
    }>;
  };
  auditLog: Array<{ at: string; action: string; detail: string }>;
  plans: Array<{
    name: string;
    price: string;
    currency: string;
    features: string[];
  }>;
  plansFromDatabase: boolean;
  health: { version: string; startedAt: string; uptimeSeconds: number };
};

async function adminFetch(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    credentials: "include",
    headers: { "content-type": "application/json" },
    ...init,
  });
  const data = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  return { ok: response.ok, status: response.status, data };
}

export default function AdminPanelPage() {
  const { t, lang, setLang } = useLanguage();
  const [phase, setPhase] = useState<
    "loading" | "not-configured" | "login" | "panel"
  >("loading");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [busy, setBusy] = useState(false);
  const [annEn, setAnnEn] = useState("");
  const [annBn, setAnnBn] = useState("");
  const [guestLimit, setGuestLimit] = useState("");

  const loadOverview = useCallback(async () => {
    const result = await adminFetch("/api/admin/overview");
    if (result.ok) {
      const data = result.data as unknown as Overview;
      setOverview(data);
      setAnnEn(data.settings?.announcement.en ?? "");
      setAnnBn(data.settings?.announcement.bn ?? "");
      setGuestLimit(String(data.settings?.guestRateLimitPer10Min ?? ""));
      setPhase("panel");
    } else if (result.status === 503) {
      setPhase("not-configured");
    } else {
      setPhase("login");
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const session = await adminFetch("/api/admin/session");
      if (!session.data.configured) setPhase("not-configured");
      else if (session.data.authenticated) await loadOverview();
      else setPhase("login");
    })();
  }, [loadOverview]);

  const login = async () => {
    if (!password || loggingIn) return;
    setLoggingIn(true);
    setLoginError(null);
    try {
      const result = await adminFetch("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      if (result.ok) {
        setPassword("");
        await loadOverview();
      } else if (result.status === 429) {
        setLoginError(
          t(
            "Too many attempts. Wait 10 minutes and try again.",
            "অনেকবার চেষ্টা হয়েছে। ১০ মিনিট অপেক্ষা করে আবার চেষ্টা করো।"
          )
        );
      } else if (result.status === 503) {
        setPhase("not-configured");
      } else {
        setLoginError(
          t("Wrong password. Try again.", "ভুল পাসওয়ার্ড। আবার চেষ্টা করো।")
        );
      }
    } catch {
      setLoginError(
        t("Could not reach the server.", "সার্ভারে পৌঁছানো যায়নি।")
      );
    } finally {
      setLoggingIn(false);
    }
  };

  const logout = async () => {
    await adminFetch("/api/admin/logout", { method: "POST", body: "{}" });
    setOverview(null);
    setPhase("login");
  };

  const mutate = async (path: string, body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const result = await adminFetch(path, {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (result.ok) {
        // Toggle/default responses carry the refreshed overview fields.
        setOverview(prev =>
          prev ? { ...prev, ...(result.data as Partial<Overview>) } : prev
        );
        await loadOverview();
      } else if (result.status === 401) {
        setPhase("login");
      }
    } finally {
      setBusy(false);
    }
  };

  const when = (iso: string | null) =>
    iso
      ? new Date(iso).toLocaleString(lang === "bn" ? "bn-BD" : "en-GB")
      : t("never", "কখনো না");

  const stateBadge = (state: ProviderRow["state"]) => {
    switch (state) {
      case "live":
        return <Badge>{t("Live", "লাইভ")}</Badge>;
      case "error":
        return (
          <Badge variant="destructive">
            {t("Last call failed", "শেষ কল ব্যর্থ")}
          </Badge>
        );
      case "unknown":
        return (
          <Badge variant="secondary">
            {t("Key set, not tested yet", "কী আছে, এখনো পরীক্ষা হয়নি")}
          </Badge>
        );
      default:
        return (
          <Badge variant="secondary">{t("Not configured", "চালু করা হয়নি")}</Badge>
        );
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <ShieldCheck className="h-7 w-7 shrink-0 text-primary" />
          {t("FIDARAR AI Admin Panel", "FIDARAR AI অ্যাডমিন প্যানেল")}
        </h1>
        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="min-h-11"
            onClick={() => setLang(lang === "bn" ? "en" : "bn")}
          >
            {lang === "bn" ? "EN" : "বাংলা"}
          </Button>
          {phase === "panel" && (
            <>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11"
                onClick={() => void loadOverview()}
                disabled={busy}
              >
                <RefreshCw className="mr-1.5 h-4 w-4" />
                {t("Refresh", "আবার দেখো")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11"
                onClick={() => void logout()}
              >
                <LogOut className="mr-1.5 h-4 w-4" />
                {t("Log out", "লগ আউট")}
              </Button>
            </>
          )}
        </div>
      </header>

      {phase === "loading" && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          {t("Loading…", "লোড হচ্ছে…")}
        </p>
      )}

      {phase === "not-configured" && (
        <Card className="space-y-3 p-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <Lock className="h-5 w-5 text-primary" />
            {t("Admin Panel is not set up yet", "অ্যাডমিন প্যানেল এখনো বসানো হয়নি")}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t(
              "To switch it on, add an environment variable named ADMIN_PANEL_PASSWORD in the Vercel project settings (Production), choose a strong password of at least 8 characters, then redeploy. The password is never typed in chat and never appears in code.",
              "চালু করতে Vercel project settings-এ (Production) ADMIN_PANEL_PASSWORD নামে একটা environment variable যোগ করো, কমপক্ষে ৮ অক্ষরের শক্ত পাসওয়ার্ড দাও, তারপর redeploy করো। পাসওয়ার্ড কখনো চ্যাটে বা code-এ লেখা হয় না।"
            )}
          </p>
        </Card>
      )}

      {phase === "login" && (
        <Card className="mx-auto max-w-sm space-y-3 p-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <Lock className="h-5 w-5 text-primary" />
            {t("Admin login", "অ্যাডমিন লগ ইন")}
          </h2>
          <form
            onSubmit={event => {
              event.preventDefault();
              void login();
            }}
            className="space-y-3"
          >
            <Input
              type="password"
              value={password}
              onChange={event => setPassword(event.target.value)}
              placeholder={t("Admin password", "অ্যাডমিন পাসওয়ার্ড")}
              aria-label={t("Admin password", "অ্যাডমিন পাসওয়ার্ড")}
              autoComplete="current-password"
              className="min-h-11"
            />
            {loginError && (
              <p className="text-sm text-destructive" role="alert">
                {loginError}
              </p>
            )}
            <Button
              type="submit"
              disabled={!password || loggingIn}
              className="min-h-11 w-full"
            >
              {loggingIn && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("Log in", "লগ ইন")}
            </Button>
          </form>
        </Card>
      )}

      {phase === "panel" && overview && (
        <>
          <p className="rounded-md bg-muted p-3 text-sm" role="status">
            {t(
              "Settings, usage counters and the audit log are kept in server memory for now (no database yet), so they reset when the server restarts.",
              "Settings, ব্যবহারের হিসাব আর audit log এখন server memory-তে থাকে (database এখনো নেই), তাই server restart হলে reset হয়ে যাবে।"
            )}
          </p>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold">
              {t("AI providers (admin only)", "AI প্রোভাইডার (শুধু অ্যাডমিন)")}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {overview.providers.map(provider => (
                <Card key={provider.id} className="min-w-0 space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">{provider.name}</h3>
                    {stateBadge(provider.state)}
                    <Badge variant={provider.enabled ? "default" : "secondary"}>
                      {provider.enabled
                        ? t("On", "চালু")
                        : t("Off", "বন্ধ")}
                    </Badge>
                  </div>
                  <p className="break-all text-xs text-muted-foreground">
                    {t("Model", "মডেল")}: {provider.model}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("Last success", "শেষ সফল")}: {when(provider.lastSuccessAt)}
                    <br />
                    {t("Last failure", "শেষ ব্যর্থ")}: {when(provider.lastFailureAt)}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-11"
                    disabled={busy}
                    onClick={() =>
                      void mutate(`/api/admin/providers/${provider.id}/toggle`, {
                        enabled: !provider.enabled,
                      })
                    }
                  >
                    {provider.enabled
                      ? t("Turn off", "বন্ধ করো")
                      : t("Turn on", "চালু করো")}
                  </Button>
                </Card>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold">
              {t("FIDARAR models and their mapping", "FIDARAR মডেল ও তাদের mapping")}
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {overview.variants.map(variant => (
                <Card key={variant.id} className="min-w-0 space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">{variant.name}</h3>
                    {variant.isDefault && (
                      <Badge>{t("Default", "Default")}</Badge>
                    )}
                    {variant.comingSoon && (
                      <Badge variant="secondary">
                        {t("Coming soon", "শীঘ্রই আসছে")}
                      </Badge>
                    )}
                  </div>
                  <p className="break-all text-xs text-muted-foreground">
                    {variant.providerName
                      ? `${variant.providerName} · ${variant.model}`
                      : t("No provider mapped yet", "এখনো কোনো প্রোভাইডার map করা নেই")}
                    <br />
                    {t("Max answer tokens", "সর্বোচ্চ উত্তর token")}:{" "}
                    {variant.maxTokens}
                  </p>
                  {!variant.comingSoon && !variant.isDefault && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-11"
                      disabled={busy}
                      onClick={() =>
                        void mutate("/api/admin/default-variant", {
                          variant: variant.id,
                        })
                      }
                    >
                      {t("Make default", "Default করো")}
                    </Button>
                  )}
                </Card>
              ))}
            </div>
          </section>

          <Card className="space-y-3 p-4">
            <h2 className="font-semibold">{t("Platform", "প্ল্যাটফর্ম")}</h2>
            <ul className="space-y-2">
              {(
                [
                  ["ai", t("AI", "AI")],
                  ["database", t("Database", "ডাটাবেস")],
                  ["auth", t("Accounts / login", "অ্যাকাউন্ট / লগ ইন")],
                  ["payments", t("Payments", "পেমেন্ট")],
                  ["credits", t("Credits", "ক্রেডিট")],
                  [
                    "youtubeSearch",
                    t("YouTube search (API key)", "YouTube সার্চ (API key)"),
                  ],
                ] as const
              ).map(([key, label]) => (
                <li
                  key={key}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-sm">{label}</span>
                  <Badge
                    variant={overview.platform[key] ? "default" : "secondary"}
                  >
                    {overview.platform[key]
                      ? t("On", "চালু")
                      : t("Not set up yet", "এখনো বসানো হয়নি")}
                  </Badge>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              {t("Checked", "যাচাই")}: {when(overview.checkedAt)}
            </p>
          </Card>


          <section className="space-y-3">
            <h2 className="text-lg font-semibold">
              {t("Usage", "ব্যবহার")}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t("Counting since", "গণনা শুরু")}:{" "}
              {when(overview.usage.countingSince)} ·{" "}
              {t(
                "real requests only, resets on server restart",
                "শুধু আসল request, server restart-এ reset"
              )}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {overview.usage.rows.map(row => (
                <Card key={row.key} className="min-w-0 space-y-1 p-4">
                  <h3 className="font-semibold">
                    {row.key === "chat"
                      ? t("Chat messages", "চ্যাট বার্তা")
                      : row.key === "websiteBuilder"
                        ? t("Website builder", "ওয়েবসাইট বিল্ডার")
                        : row.key === "aiAgent"
                          ? t("AI Agent steps", "AI এজেন্ট ধাপ")
                          : row.key === "webSearch"
                            ? t("Web searches", "ওয়েব সার্চ")
                            : row.key === "youtubeSearch"
                              ? t("YouTube searches", "YouTube সার্চ")
                              : row.key === "liveTools"
                                ? t(
                                    "Live tools (weather/currency/prayer/calculator)",
                                    "Live tools (আবহাওয়া/মুদ্রা/নামাজ/হিসাব)"
                                  )
                                : t("Model compare", "মডেল তুলনা")}
                  </h3>
                  <p className="text-sm">
                    {t("Today", "আজ")}: {row.today} · {t("Total", "মোট")}:{" "}
                    {row.total}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("Success", "সফল")}: {row.success} ·{" "}
                    {t("Failed", "ব্যর্থ")}: {row.failure}
                    {row.successRate !== null &&
                      ` · ${t("Success rate", "সফলতার হার")}: ${row.successRate}%`}
                    {row.avgMs !== null &&
                      ` · ${t("Average time", "গড় সময়")}: ${(row.avgMs / 1000).toFixed(1)}s`}
                  </p>
                </Card>
              ))}
            </div>
          </section>

          <Card className="space-y-4 p-4">
            <h2 className="font-semibold">
              {t("Platform controls", "প্ল্যাটফর্ম নিয়ন্ত্রণ")}
            </h2>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {t("Maintenance mode", "রক্ষণাবেক্ষণ মোড")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t(
                    "Users see a polite maintenance message; you can still open this panel.",
                    "ব্যবহারকারীরা ভদ্র রক্ষণাবেক্ষণের বার্তা দেখবে; তুমি এই panel খুলতে পারবে।"
                  )}
                </p>
              </div>
              <Button
                variant={overview.settings.maintenance ? "destructive" : "outline"}
                size="sm"
                className="min-h-11"
                disabled={busy}
                onClick={() =>
                  void mutate("/api/admin/settings", {
                    maintenance: !overview.settings.maintenance,
                  })
                }
              >
                {overview.settings.maintenance
                  ? t("Turn off maintenance", "রক্ষণাবেক্ষণ বন্ধ করো")
                  : t("Turn on maintenance", "রক্ষণাবেক্ষণ চালু করো")}
              </Button>
            </div>
            <ul className="space-y-2">
              {(
                [
                  ["guestChat", t("Guest chat", "অতিথি চ্যাট")],
                  ["websiteBuilder", t("Website builder", "ওয়েবসাইট বিল্ডার")],
                  ["aiAgent", t("AI Agent", "AI এজেন্ট")],
                  ["multiAi", t("Model compare", "মডেল তুলনা")],
                  ["webSearch", t("Web search in chat", "চ্যাটে ওয়েব সার্চ")],
                  [
                    "youtubeSearch",
                    t("YouTube search in chat", "চ্যাটে YouTube সার্চ"),
                  ],
                ] as const
              ).map(([key, label]) => (
                <li
                  key={key}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-sm">{label}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-11"
                    disabled={busy}
                    onClick={() =>
                      void mutate("/api/admin/settings", {
                        features: {
                          [key]: !overview.settings.features[key],
                        },
                      })
                    }
                  >
                    {overview.settings.features[key]
                      ? t("On — turn off", "চালু — বন্ধ করো")
                      : t("Off — turn on", "বন্ধ — চালু করো")}
                  </Button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1 text-sm">
                {t(
                  "Guest chat limit (messages per 10 minutes, per visitor)",
                  "অতিথি চ্যাট সীমা (প্রতি দর্শক, ১০ মিনিটে বার্তা)"
                )}
                <Input
                  type="number"
                  min={1}
                  max={500}
                  value={guestLimit}
                  onChange={event => setGuestLimit(event.target.value)}
                  className="mt-1 min-h-11"
                />
              </label>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11"
                disabled={busy || !guestLimit}
                onClick={() =>
                  void mutate("/api/admin/settings", {
                    guestRateLimitPer10Min: Number(guestLimit),
                  })
                }
              >
                {t("Save limit", "সীমা সেভ করো")}
              </Button>
            </div>
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="font-semibold">
              {t("Announcement banner", "ঘোষণা ব্যানার")}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t(
                "Shown at the top of the site. Write both languages; users see their own.",
                "সাইটের উপরে দেখাবে। দুই ভাষাতেই লেখো; ব্যবহারকারী নিজের ভাষাটা দেখবে।"
              )}
            </p>
            <label className="block text-sm">
              English
              <Textarea
                value={annEn}
                maxLength={300}
                onChange={event => setAnnEn(event.target.value)}
                placeholder="e.g. FIDARAR Smart is now live!"
                className="mt-1"
              />
            </label>
            <label className="block text-sm">
              বাংলা
              <Textarea
                value={annBn}
                maxLength={300}
                onChange={event => setAnnBn(event.target.value)}
                placeholder="যেমন: FIDARAR Smart এখন চালু!"
                className="mt-1"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                className="min-h-11"
                disabled={busy || (!annEn.trim() && !annBn.trim())}
                onClick={() =>
                  void mutate("/api/admin/settings", {
                    announcement: { enabled: true, en: annEn, bn: annBn },
                  })
                }
              >
                {t("Publish announcement", "ঘোষণা প্রকাশ করো")}
              </Button>
              {overview.settings.announcement.enabled && (
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-11"
                  disabled={busy}
                  onClick={() =>
                    void mutate("/api/admin/settings", {
                      announcement: { enabled: false, en: annEn, bn: annBn },
                    })
                  }
                >
                  {t("Hide announcement", "ঘোষণা লুকাও")}
                </Button>
              )}
              <Badge
                variant={
                  overview.settings.announcement.enabled
                    ? "default"
                    : "secondary"
                }
                className="self-center"
              >
                {overview.settings.announcement.enabled
                  ? t("Showing now", "এখন দেখাচ্ছে")
                  : t("Hidden", "লুকানো")}
              </Badge>
            </div>
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="font-semibold">{t("Plans and prices", "প্ল্যান ও দাম")}</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {overview.plans.map(plan => (
                <div key={plan.name} className="min-w-0 rounded-md border p-3">
                  <p className="font-semibold">{plan.name}</p>
                  <p className="text-sm">
                    ৳{plan.price}
                    <span className="text-muted-foreground">
                      {" "}
                      / {t("month", "মাস")}
                    </span>
                  </p>
                  <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                    {plan.features.map(feature => (
                      <li key={feature} className="break-words">
                        {feature}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {overview.plansFromDatabase
                ? t(
                    "Prices come from the database.",
                    "দাম database থেকে আসছে।"
                  )
                : t(
                    "Read-only for now: prices are fixed in code until the database is connected, then they can be edited safely.",
                    "এখন read-only: database চালু না হওয়া পর্যন্ত দাম code-এ ঠিক করা, তারপর নিরাপদে বদলানো যাবে।"
                  )}
            </p>
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="font-semibold">{t("System health", "সিস্টেমের অবস্থা")}</h2>
            <p className="text-sm">
              {t("Version", "সংস্করণ")}: {overview.health.version} ·{" "}
              {t("Server started", "Server চালু")}:{" "}
              {when(overview.health.startedAt)} · {t("Uptime", "চলমান সময়")}:{" "}
              {Math.floor(overview.health.uptimeSeconds / 60)}{" "}
              {t("minutes", "মিনিট")}
            </p>
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="font-semibold">{t("Audit log", "Audit log")}</h2>
            {overview.auditLog.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t(
                  "No admin actions recorded since this server started.",
                  "এই server চালু হওয়ার পর থেকে কোনো admin কাজ রেকর্ড হয়নি।"
                )}
              </p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {overview.auditLog.slice(0, 30).map((entry, index) => (
                  <li key={index} className="break-words">
                    {when(entry.at)} — {entry.action}
                    {entry.detail ? `: ${entry.detail}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="space-y-2 p-4">
            <h2 className="font-semibold">
              {t("Coming with the database", "Database চালু হলে আসবে")}
            </h2>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              <li>
                {t(
                  "User list, search, ban/unban and plan changes per user",
                  "ব্যবহারকারীর তালিকা, খোঁজা, ban/unban আর প্রতি ব্যবহারকারীর প্ল্যান বদল"
                )}
              </li>
              <li>
                {t(
                  "Permanent usage history and cost reports",
                  "স্থায়ী ব্যবহারের ইতিহাস ও খরচের report"
                )}
              </li>
              <li>
                {t(
                  "API keys for developers, with per-key limits",
                  "Developer-দের জন্য API key, প্রতি key-তে সীমাসহ"
                )}
              </li>
              <li>
                {t(
                  "Settings, announcements and this audit log saved permanently",
                  "Settings, ঘোষণা আর এই audit log স্থায়ীভাবে সেভ"
                )}
              </li>
            </ul>
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="font-semibold">
              {t("Recent AI errors", "সাম্প্রতিক AI সমস্যা")}
            </h2>
            {overview.recentErrors.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t(
                  "No errors recorded since this server started.",
                  "এই server চালু হওয়ার পর থেকে কোনো সমস্যা রেকর্ড হয়নি।"
                )}
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {overview.recentErrors.map((error, index) => (
                  <li key={index} className="break-words">
                    {when(error.at)} — {error.providerName}: {error.detail}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
