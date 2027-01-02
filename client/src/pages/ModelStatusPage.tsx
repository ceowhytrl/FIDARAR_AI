import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import type { ModelVariant } from "@/lib/featureTypes";
import { Activity, Loader2, RefreshCw } from "lucide-react";

/**
 * Public model status: FIDARAR model variants only, no provider
 * details. (The detailed view lives in the Admin Panel.)
 */
export default function ModelStatusPage() {
  const { t, lang } = useLanguage();
  const status = trpc.modelStatus.status.useQuery();

  const stateBadge = (state: ModelVariant["state"]) => {
    switch (state) {
      case "available":
        return <Badge>{t("Live", "লাইভ")}</Badge>;
      case "coming-soon":
        return <Badge variant="secondary">{t("Coming soon", "শীঘ্রই আসছে")}</Badge>;
      case "demo":
        return <Badge variant="secondary">{t("Demo", "ডেমো")}</Badge>;
      default:
        return (
          <Badge variant="secondary">{t("Unavailable", "পাওয়া যাচ্ছে না")}</Badge>
        );
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8">
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
          <Activity className="h-7 w-7 shrink-0 text-primary" />
          {t("FIDARAR Models", "FIDARAR মডেল")}
        </h1>
        <p className="text-muted-foreground">
          {t(
            "The FIDARAR models you can choose in chat, and whether each one is available.",
            "চ্যাটে যেই FIDARAR মডেলগুলো বেছে নিতে পারো, আর কোনটা এখন পাওয়া যাচ্ছে।"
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
        <p className="text-sm text-muted-foreground">
          {t("Loading models…", "মডেল লোড হচ্ছে…")}
        </p>
      ) : status.isError || !status.data ? (
        <p className="rounded-md bg-muted p-3 text-sm" role="status">
          {t(
            "Models could not be loaded. Please try again.",
            "মডেল লোড করা যায়নি। আবার চেষ্টা করো।"
          )}
        </p>
      ) : (
        <section className="grid gap-3 sm:grid-cols-3">
          {status.data.variants.map(variant => (
            <Card key={variant.id} className="min-w-0 space-y-2 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold">{variant.name}</h2>
                {stateBadge(variant.state)}
              </div>
              <p className="text-sm text-muted-foreground">
                {lang === "bn"
                  ? variant.descriptionBn
                  : variant.descriptionEn}
              </p>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}
