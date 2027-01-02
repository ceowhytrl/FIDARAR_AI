import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
  };
  settingsStorage: "memory";
  checkedAt: string;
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

  const loadOverview = useCallback(async () => {
    const result = await adminFetch("/api/admin/overview");
    if (result.ok) {
      setOverview(result.data as unknown as Overview);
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
              "Provider on/off and the default model are kept in server memory for now (no database yet), so they reset when the server restarts.",
              "প্রোভাইডার চালু/বন্ধ আর default মডেল এখন server memory-তে থাকে (database এখনো নেই), তাই server restart হলে reset হয়ে যাবে।"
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
