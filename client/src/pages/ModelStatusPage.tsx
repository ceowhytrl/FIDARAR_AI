import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { dataApi, type ApiHealth, type AppVersion } from "@/lib/dataApi";
import type { ProviderStatus } from "@/lib/featureTypes";
import { Activity, Loader2, RefreshCw } from "lucide-react";

/**
 * Model Status (restored feature): real provider/platform status from
 * the server. Viewing this page never spends a paid AI call — "live"
 * means the last real call succeeded, "unknown" means a key is set
 * but nothing has called it since this server instance started.
 */
export default function ModelStatusPage() {
  const { t, lang } = useLanguage();
  const status = trpc.modelStatus.status.useQuery();
  const [health, setHealth] = useState<ApiHealth | null>(null);
  const [version, setVersion] = useState<AppVersion | null>(null);

  useEffect(() => {
    void dataApi.health().then(setHealth);
    void dataApi.version().then(setVersion);
  }, []);

  const stateBadge = (state: ProviderStatus["state"]) => {
    switch (state) {
      case "live":
        return <Badge>{t("Live", "লাইভ")}</Badge>;
      case "error":
        return <Badge variant="destructive">{t("Last call failed", "শেষ কল ব্যর্থ")}</Badge>;
      case "unknown":
        return <Badge variant="secondary">{t("Key set, not tested yet", "কী আছে, এখনো পরীক্ষা হয়নি")}</Badge>;
      default:
        return <Badge variant="secondary">{t("Not configured", "চালু করা হয়নি")}</Badge>;
    }
  };

  const when = (iso: string | null) =>
    iso
      ? new Date(iso).toLocaleString(lang === "bn" ? "bn-BD" : "en-GB")
      : t("never", "কখনো না");

  const platformRows = status.data
    ? [
        { label: t("Database", "ডাটাবেস"), on: status.data.platform.database },
        { label: t("Accounts / login", "অ্যাকাউন্ট / লগ ইন"), on: status.data.platform.auth },
        { label: t("Payments", "পেমেন্ট"), on: status.data.platform.payments },
        { label: t("Credits", "ক্রেডিট"), on: status.data.platform.credits },
      ]
    : [];

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8">
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
          <Activity className="h-7 w-7 shrink-0 text-primary" />
          {t("Model Status", "মডেলের অবস্থা")}
        </h1>
        <p className="text-muted-foreground">
          {t(
            "Which AI providers are connected to FIDARAR AI, and what happened on their last real call.",
            "কোন AI প্রোভাইডার FIDARAR AI-এর সাথে যুক্ত আছে, আর শেষ আসল কলে কী হয়েছে।"
          )}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="min-h-11"
          onClick={() => void status.refetch()}
          disabled={status.isFetching}
        >
          {status.isFetching ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 h-4 w-4" />
          )}
          {t("Refresh", "আবার দেখো")}
        </Button>
      </header>

      {status.isLoading ? (
        <p className="text-sm text-muted-foreground">{t("Loading status…", "অবস্থা লোড হচ্ছে…")}</p>
      ) : status.isError || !status.data ? (
        <p className="rounded-md bg-muted p-3 text-sm" role="status">
          {t("Status could not be loaded. Please try again.", "অবস্থা লোড করা যায়নি। আবার চেষ্টা করো।")}
        </p>
      ) : (
        <>
          <section className="grid gap-3 sm:grid-cols-2">
            {status.data.providers.map(provider => (
              <Card key={provider.id} className="min-w-0 space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold">{provider.name}</h2>
                  {stateBadge(provider.state)}
                </div>
                <p className="break-all text-xs text-muted-foreground">
                  {t("Model", "মডেল")}: {provider.model}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("Last success", "শেষ সফল")}: {when(provider.lastSuccessAt)}
                  <br />
                  {t("Last failure", "শেষ ব্যর্থ")}: {when(provider.lastFailureAt)}
                </p>
              </Card>
            ))}
          </section>

          <Card className="space-y-3 p-4">
            <h2 className="font-semibold">{t("Platform", "প্ল্যাটফর্ম")}</h2>
            <ul className="space-y-2">
              {platformRows.map(row => (
                <li key={row.label} className="flex items-center justify-between gap-2">
                  <span className="text-sm">{row.label}</span>
                  <Badge variant={row.on ? "default" : "secondary"}>
                    {row.on ? t("On", "চালু") : t("Not set up yet", "এখনো বসানো হয়নি")}
                  </Badge>
                </li>
              ))}
              <li className="flex items-center justify-between gap-2">
                <span className="text-sm">{t("API health", "API অবস্থা")}</span>
                <Badge variant={health?.ok ? "default" : "secondary"}>
                  {health?.ok ? t("OK", "ঠিক আছে") : t("Unknown", "জানা নেই")}
                </Badge>
              </li>
            </ul>
            <p className="text-xs text-muted-foreground">
              {t("Checked", "যাচাই")}: {when(status.data.checkedAt)}
              {version ? ` · FIDARAR AI v${version.version}` : ""}
            </p>
          </Card>
        </>
      )}
    </div>
  );
}
