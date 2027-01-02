import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import type { MultiAiResult, ProviderStatus } from "@/lib/featureTypes";
import { Loader2, Scale } from "lucide-react";

/**
 * Multi-AI comparison (restored feature): one question, answered side
 * by side by every provider that really has a key on the server.
 * Providers without a key say so honestly — no fake answers.
 */
export default function MultiAiPage() {
  const { t, lang } = useLanguage();
  const [question, setQuestion] = useState("");
  const [results, setResults] = useState<MultiAiResult[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const providers = trpc.multiAi.providers.useQuery();
  const compare = trpc.multiAi.compare.useMutation();

  const stateBadge = (state: ProviderStatus["state"] | MultiAiResult["state"]) => {
    switch (state) {
      case "live":
        return <Badge>{t("Live", "লাইভ")}</Badge>;
      case "error":
        return <Badge variant="destructive">{t("Error", "সমস্যা")}</Badge>;
      case "unknown":
        return <Badge variant="secondary">{t("Key set, not tested yet", "কী আছে, এখনো পরীক্ষা হয়নি")}</Badge>;
      default:
        return <Badge variant="secondary">{t("Not configured", "চালু করা হয়নি")}</Badge>;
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
      void providers.refetch();
    } catch {
      setMessage(t("Something went wrong. Please try again.", "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করো।"));
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8">
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
          <Scale className="h-7 w-7 shrink-0 text-primary" />
          {t("Multi-AI Compare", "মাল্টি-AI তুলনা")}
        </h1>
        <p className="text-muted-foreground">
          {t(
            "Ask once and compare answers from every AI provider connected to FIDARAR AI.",
            "একবার প্রশ্ন করো, FIDARAR AI-এর সাথে যুক্ত সব AI প্রোভাইডারের উত্তর পাশাপাশি তুলনা করো।"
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
          {compare.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {compare.isPending
            ? t("Asking every provider…", "সব প্রোভাইডারকে জিজ্ঞেস করা হচ্ছে…")
            : t("Compare answers", "উত্তর তুলনা করো")}
        </Button>
        {message ? (
          <p className="rounded-md bg-muted p-3 text-sm" role="status">
            {message}
          </p>
        ) : null}
      </Card>

      <section className="grid gap-3 sm:grid-cols-2">
        {(results ??
          (providers.data ?? []).map(p => ({
            id: p.id,
            name: p.name,
            model: p.model,
            state: p.state,
            answer: null,
            latencyMs: null,
          }))).map(result => (
          <Card key={result.id} className="min-w-0 space-y-2 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold">{result.name}</h2>
              {stateBadge(result.state)}
            </div>
            <p className="break-all text-xs text-muted-foreground">
              {t("Model", "মডেল")}: {result.model}
              {result.latencyMs !== null
                ? ` · ${(result.latencyMs / 1000).toFixed(1)}s`
                : ""}
            </p>
            {result.answer ? (
              <div className="whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-sm leading-relaxed">
                {result.answer}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {result.state === "not-configured"
                  ? t(
                      "No key for this provider on the server yet, so it cannot answer.",
                      "সার্ভারে এই প্রোভাইডারের কী এখনো বসানো হয়নি, তাই এটা উত্তর দিতে পারবে না।"
                    )
                  : result.state === "error"
                    ? t(
                        "This provider could not answer this time.",
                        "এই প্রোভাইডার এবার উত্তর দিতে পারেনি।"
                      )
                    : t("Ask a question to see its answer here.", "প্রশ্ন করলেই এর উত্তর এখানে দেখবে।")}
              </p>
            )}
          </Card>
        ))}
      </section>
      {providers.isLoading ? (
        <p className="text-sm text-muted-foreground">{t("Loading providers…", "প্রোভাইডার লোড হচ্ছে…")}</p>
      ) : null}
    </div>
  );
}
