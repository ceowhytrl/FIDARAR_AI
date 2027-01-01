import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";

/**
 * Upgrade page. Plans and prices come only from the server
 * (sslcommerzPayment.getPlans). If no plan is returned, payments are
 * honestly shown as not enabled yet — no invented tiers or prices.
 */
export default function UpgradePage() {
  const { t } = useLanguage();
  const plansQuery = trpc.sslcommerzPayment.getPlans.useQuery(undefined, { retry: false });
  const plans = plansQuery.data?.plans ?? [];
  const paymentConfigured = plansQuery.data?.paymentConfigured === true;

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-secondary/20 py-12 px-4">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold mb-4">{t("FIDARAR AI plans", "FIDARAR AI প্ল্যান")}</h1>
          <p className="text-lg text-muted-foreground">
            {t("Plans offered by WHYTRL for FIDARAR AI", "FIDARAR AI-এর জন্য WHYTRL-এর প্ল্যান")}
          </p>
        </div>

        {plansQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
            <Loader2 className="w-6 h-6 animate-spin" />
            {t("Loading plans...", "প্ল্যান লোড হচ্ছে...")}
          </div>
        ) : plansQuery.isError || plans.length === 0 ? (
          <Card className="max-w-xl mx-auto p-8 text-center space-y-3">
            <AlertCircle className="w-10 h-10 mx-auto text-muted-foreground" />
            <h2 className="text-xl font-semibold">
              {t("Payments are not enabled yet", "পেমেন্ট এখনো চালু হয়নি")}
            </h2>
            <p className="text-muted-foreground">
              {t(
                "Paid plans are not available right now. When they are, the plans and their prices will be shown here and on the payment page.",
                "পেইড প্ল্যান এখন পাওয়া যাচ্ছে না। চালু হলে প্ল্যান ও সেগুলোর দাম এখানে এবং পেমেন্ট পেজে দেখানো হবে।"
              )}
            </p>
            <Button asChild variant="outline">
              <Link href="/chat">{t("Continue to chat", "চ্যাটে যান")}</Link>
            </Button>
          </Card>
        ) : (
          <>
            {!paymentConfigured && (
              <Card className="max-w-xl mx-auto p-6 text-center mb-8">
                <p className="font-medium">
                  {t(
                    "Payments are not enabled yet. These plans cannot be bought until payment is set up.",
                    "পেমেন্ট এখনো চালু হয়নি। পেমেন্ট সেটআপ না হওয়া পর্যন্ত এই প্ল্যান কেনা যাবে না।"
                  )}
                </p>
              </Card>
            )}
          <div className="grid md:grid-cols-3 gap-6 mb-12">
            {plans.map((plan) => (
              <Card key={plan.id} className="relative flex flex-col p-6 hover:shadow-lg transition-all">
                <div className="mb-6">
                  <h3 className="text-2xl font-bold mb-2 capitalize">{plan.name}</h3>
                  {plan.description && (
                    <p className="text-sm text-muted-foreground mb-4">{plan.description}</p>
                  )}
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-bold">
                      {plan.currency} {plan.price}
                    </span>
                    <span className="text-muted-foreground">
                      /{plan.billingCycle === "monthly" ? t("month", "মাস") : t("year", "বছর")}
                    </span>
                  </div>
                </div>

                <div className="flex-1 mb-6 space-y-3">
                  {(plan.features ?? []).map((feature) => (
                    <div key={feature} className="flex items-start gap-2">
                      <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
                      <span className="text-sm">{feature}</span>
                    </div>
                  ))}
                  {plan.videoLimit != null && plan.videoLimit > 0 && (
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
                      <span className="text-sm">
                        {t(`${plan.videoLimit} videos per day`, `প্রতিদিন ${plan.videoLimit}টি ভিডিও`)}
                      </span>
                    </div>
                  )}
                  {plan.imageLimit != null && plan.imageLimit > 0 && (
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
                      <span className="text-sm">
                        {t(`${plan.imageLimit} images per day`, `প্রতিদিন ${plan.imageLimit}টি ছবি`)}
                      </span>
                    </div>
                  )}
                </div>

                {paymentConfigured ? (
                  <Button asChild className="w-full">
                    <Link href="/payment">{t("Choose on the payment page", "পেমেন্ট পেজে বেছে নিন")}</Link>
                  </Button>
                ) : (
                  <Button disabled className="w-full">
                    {t("Payments not enabled yet", "পেমেন্ট এখনো চালু হয়নি")}
                  </Button>
                )}
              </Card>
            ))}
          </div>
          </>
        )}

        <div className="bg-card rounded-lg p-8 border max-w-3xl mx-auto">
          <h2 className="text-2xl font-bold mb-6">{t("Questions", "প্রশ্নোত্তর")}</h2>
          <div className="space-y-6">
            <div>
              <h3 className="font-semibold mb-2">{t("Where do I see the exact price?", "সঠিক দাম কোথায় দেখব?")}</h3>
              <p className="text-muted-foreground">
                {t(
                  "The price shown on the payment page before you pay is the price that applies.",
                  "পেমেন্ট করার আগে পেমেন্ট পেজে যে দাম দেখানো হবে, সেটাই প্রযোজ্য দাম।"
                )}
              </p>
            </div>
            <div>
              <h3 className="font-semibold mb-2">{t("Can I cancel?", "বাতিল করতে পারব কি?")}</h3>
              <p className="text-muted-foreground">
                {t(
                  "If you have an active paid subscription, you can cancel it from the payment page settings.",
                  "সক্রিয় পেইড সাবস্ক্রিপশন থাকলে পেমেন্ট পেজের সেটিংস থেকে তা বাতিল করতে পারবেন।"
                )}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
