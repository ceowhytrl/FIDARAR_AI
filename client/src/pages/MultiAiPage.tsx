import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import type { MultiAiResult, ModelVariant } from "@/lib/featureTypes";
import { Loader2, Scale } from "lucide-react";

/**
 * Model comparison: one question, answered side by side by the
 * FIDARAR model variants. Only FIDARAR names are shown.
 */
export default function MultiAiPage() {
  const { t, lang } = useLanguage();
  const [question, setQuestion] = useState("");
  const [results, setResults] = useState<MultiAiResult[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const variants = trpc.multiAi.variants.useQuery();
  const compare = trpc.multiAi.compare.useMutation();

  const stateBadge = (state: ModelVariant["state"] | MultiAiResult["state"]) => {
    switch (state) {
      case "live":
      case "available":
        return <Badge>{t("Live", "লাইভ")}</Badge>;
      case "coming-soon":
        return <Badge variant="secondary">{t("Coming soon", "শীঘ্রই আসছে")}</Badge>;
      case "error":
        return <Badge variant="destructive">{t("Error", "সমস্যা")}</Badge>;
      case "demo":
        return <Badge variant="secondary">{t("Demo", "ডেমো")}</Badge>;
      default:
        return (
          <Badge variant="secondary">{t("Unavailable", "পাওয়া যাচ্ছে না")}</Badge>
        );
    }
  };

  const run = async () => {
    if (question.trim().length < 1 || compare.isPending) return;
    setMessage(null);
    try {
      const result = await compare.mutateAsync({
        question: question.trim(),
        language: lang,
      });
      setResults(result.results);
      setMessage(result.message);
      void variants.refetch();
    } catch {
      setMessage(
        t(
          "Something went wrong. Please try again.",
          "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করো।"
        )
      );
    }
  };

  const cards =
    results ??
    (variants.data ?? []).map(variant => ({
      id: variant.id,
      name: variant.name,
      state: variant.state,
      answer: null,
      latencyMs: null,
    }));

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8">
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
          <Scale className="h-7 w-7 shrink-0 text-primary" />
          {t("Compare FIDARAR Models", "FIDARAR মডেল তুলনা")}
        </h1>
        <p className="text-muted-foreground">
          {t(
            "Ask once and compare answers from the FIDARAR models side by side.",
            "একবার প্রশ্ন করো, FIDARAR মডেলগুলোর উত্তর পাশাপাশি তুলনা করো।"
          )}
        </p>
      </header>

      <Card className="space-y-3 p-4">
        <Textarea
          value={question}
          onChange={event => setQuestion(event.target.value)}
          maxLength={2000}
          rows={3}
          placeholder={t("Ask a question…", "প্রশ্ন লেখো…")}
          className="min-h-24"
        />
        <Button
          onClick={run}
          disabled={question.trim().length < 1 || compare.isPending}
          className="min-h-11 w-full sm:w-auto"
        >
          {compare.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : null}
          {compare.isPending
            ? t("Asking the models…", "মডেলগুলোকে জিজ্ঞেস করা হচ্ছে…")
            : t("Compare answers", "উত্তর তুলনা করো")}
        </Button>
        {message ? (
          <p className="rounded-md bg-muted p-3 text-sm" role="status">
            {message}
          </p>
        ) : null}
      </Card>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(result => (
          <Card key={result.id} className="min-w-0 space-y-2 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold">{result.name}</h2>
              {stateBadge(result.state)}
            </div>
            {result.latencyMs !== null && (
              <p className="text-xs text-muted-foreground">
                {(result.latencyMs / 1000).toFixed(1)}s
              </p>
            )}
            {result.answer ? (
              <div className="whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-sm leading-relaxed">
                {result.answer}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {result.state === "coming-soon"
                  ? t(
                      "This model is coming soon.",
                      "এই মডেল শীঘ্রই আসছে।"
                    )
                  : result.state === "error"
                    ? t(
                        "This model could not answer this time.",
                        "এই মডেল এবার উত্তর দিতে পারেনি।"
                      )
                    : result.state === "unavailable" ||
                        result.state === "demo"
                      ? t(
                          "This model is not available right now.",
                          "এই মডেল এখন পাওয়া যাচ্ছে না।"
                        )
                      : t(
                          "Ask a question to see its answer here.",
                          "প্রশ্ন করলেই এর উত্তর এখানে দেখবে।"
                        )}
              </p>
            )}
          </Card>
        ))}
      </section>
      {variants.isLoading ? (
        <p className="text-sm text-muted-foreground">
          {t("Loading models…", "মডেল লোড হচ্ছে…")}
        </p>
      ) : null}
    </div>
  );
}
