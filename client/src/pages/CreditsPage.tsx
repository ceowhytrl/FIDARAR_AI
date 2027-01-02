import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Coins, Loader2 } from "lucide-react";

/**
 * Credits (restored credit-deduction feature): daily balance, what
 * each feature costs, and the real deduction history. Without a
 * database this page says so honestly — no fake balance. Monthly
 * plan message limits are separate and unchanged.
 */
export default function CreditsPage() {
  const { t, lang } = useLanguage();
  const { isAuthenticated, loading } = useAuth();
  const status = trpc.creditDeduction.status.useQuery();
  const balance = trpc.creditDeduction.balance.useQuery(undefined, {
    enabled: isAuthenticated,
    retry: false,
  });
  const history = trpc.creditDeduction.history.useQuery(
    { limit: 30 },
    { enabled: isAuthenticated, retry: false }
  );

  const operationLabel = (operation: string) => {
    switch (operation) {
      case "chat-free":
        return t("Chat message", "চ্যাট বার্তা");
      case "website-create":
        return t("Build a website", "ওয়েবসাইট বানানো");
      case "agent-run":
        return t("Start AI Agent", "AI এজেন্ট শুরু");
      case "agent-step":
        return t("AI Agent step", "AI এজেন্টের ধাপ");
      case "multi-ai-compare":
        return t("Multi-AI compare", "মাল্টি-AI তুলনা");
      case "daily-allowance":
        return t("Daily credits", "দৈনিক ক্রেডিট");
      default:
        return operation;
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8">
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
          <Coins className="h-7 w-7 shrink-0 text-primary" />
          {t("Credits", "ক্রেডিট")}
        </h1>
        <p className="text-muted-foreground">
          {t(
            "Credits refill every day. Each feature below costs the credits shown; your monthly plan message limit stays separate.",
            "ক্রেডিট প্রতিদিন আবার ভরে যায়। নিচের প্রতিটা ফিচারে দেখানো ক্রেডিট খরচ হয়; মাসিক প্ল্যানের বার্তার সীমা আলাদা থাকে।"
          )}
        </p>
      </header>

      {status.isLoading || loading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          {t("Loading…", "লোড হচ্ছে…")}
        </p>
      ) : status.data && !status.data.configured ? (
        <Card className="space-y-2 p-4">
          <Badge variant="secondary">{t("Not switched on yet", "এখনো চালু হয়নি")}</Badge>
          <p className="text-sm leading-relaxed">
            {t(
              "The credit system needs the database, which is not set up yet — so there is no balance to show. Features still work; nothing is being charged.",
              "ক্রেডিট ব্যবস্থার জন্য ডাটাবেস দরকার, যা এখনো বসানো হয়নি — তাই দেখানোর মতো ব্যালান্স নেই। ফিচারগুলো চলছে; কোনো খরচ কাটা হচ্ছে না।"
            )}
          </p>
        </Card>
      ) : !isAuthenticated ? (
        <Card className="space-y-3 p-4">
          <p className="text-sm">
            {t(
              "Log in to see your credit balance and history.",
              "তোমার ক্রেডিট ব্যালান্স আর ইতিহাস দেখতে লগ ইন করো।"
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/login">
              <Button className="min-h-11">{t("Log in", "লগ ইন")}</Button>
            </Link>
            <Link href="/signup">
              <Button variant="outline" className="min-h-11">
                {t("Sign up free", "ফ্রি সাইন আপ")}
              </Button>
            </Link>
          </div>
        </Card>
      ) : balance.data?.configured ? (
        <Card className="space-y-1 p-4">
          <p className="text-sm text-muted-foreground">
            {t("Today's balance", "আজকের ব্যালান্স")} ·{" "}
            {balance.data.tier === "pro"
              ? "Pro"
              : balance.data.tier === "premium"
                ? "Premium"
                : t("Free", "ফ্রি")}
          </p>
          <p className="text-3xl font-bold">
            {balance.data.balance}
            <span className="text-base font-normal text-muted-foreground">
              {" "}
              / {balance.data.dailyLimit} {t("credits", "ক্রেডিট")}
            </span>
          </p>
        </Card>
      ) : null}

      {status.data ? (
        <>
          <Card className="space-y-3 p-4">
            <h2 className="font-semibold">{t("What things cost", "কীসে কত খরচ")}</h2>
            <ul className="space-y-2">
              {status.data.costs.map(item => (
                <li key={item.operation} className="flex items-center justify-between gap-2">
                  <span className="text-sm">{operationLabel(item.operation)}</span>
                  <Badge variant="secondary">
                    {item.cost} {t("credits", "ক্রেডিট")}
                  </Badge>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="font-semibold">{t("Daily credits by plan", "প্ল্যান অনুযায়ী দৈনিক ক্রেডিট")}</h2>
            <ul className="space-y-2">
              {status.data.tiers.map(tier => (
                <li key={tier.tier} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium">
                    {tier.tier === "free" ? t("Free", "ফ্রি") : tier.tier === "pro" ? "Pro" : "Premium"}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {tier.dailyCredits} {t("credits/day", "ক্রেডিট/দিন")}
                    {tier.priceBdt !== null
                      ? ` · ৳${tier.priceBdt}/${t("month", "মাস")}`
                      : ""}
                  </span>
                </li>
              ))}
            </ul>
            <Link href="/payment">
              <Button variant="outline" className="min-h-11">
                {t("See plans", "প্ল্যান দেখো")}
              </Button>
            </Link>
          </Card>
        </>
      ) : null}

      {isAuthenticated && history.data?.configured ? (
        <Card className="space-y-3 p-4">
          <h2 className="font-semibold">{t("History", "ইতিহাস")}</h2>
          {history.data.transactions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("No credit activity yet.", "এখনো কোনো ক্রেডিটের হিসাব নেই।")}
            </p>
          ) : (
            <ul className="space-y-2">
              {history.data.transactions.map(tx => (
                <li key={tx.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="min-w-0">
                    {operationLabel(tx.reason)}
                    <span className="block text-xs text-muted-foreground">
                      {new Date(tx.timestamp).toLocaleString(lang === "bn" ? "bn-BD" : "en-GB")}
                    </span>
                  </span>
                  <span className={tx.amount < 0 ? "text-destructive" : "text-primary"}>
                    {tx.amount > 0 ? `+${tx.amount}` : tx.amount} · {tx.balanceAfter}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}
    </div>
  );
}
