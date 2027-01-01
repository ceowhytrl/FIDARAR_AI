import { useState } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Check, History, Settings, AlertCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";

/**
 * Plans, subscription and history all come from the server
 * (sslcommerzPayment router). Prices are only ever the server plan prices.
 * If no plans come back, payment is honestly shown as not enabled yet.
 */
export function Payment() {
  const { t, lang } = useLanguage();
  const [payingPlanId, setPayingPlanId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const utils = trpc.useUtils();

  const plansQuery = trpc.sslcommerzPayment.getPlans.useQuery(undefined, { retry: false });
  const subscriptionQuery = trpc.sslcommerzPayment.getSubscription.useQuery(undefined, { retry: false });
  const historyQuery = trpc.sslcommerzPayment.getTransactionHistory.useQuery(undefined, { retry: false });

  const notEnabledMessage = t(
    "Payments are not enabled yet. You can see the plans below; buying opens once payment is set up.",
    "পেমেন্ট এখনো চালু হয়নি। নিচে প্ল্যানগুলো দেখতে পারো; পেমেন্ট সেটআপ হলে কেনা যাবে।"
  );

  const createPaymentMutation = trpc.sslcommerzPayment.createPaymentRequest.useMutation({
    onSuccess: (data) => {
      if (data.paymentUrl) {
        window.location.href = data.paymentUrl;
      } else {
        setPayingPlanId(null);
        setError(notEnabledMessage);
      }
    },
    onError: () => {
      setPayingPlanId(null);
      setError(
        t(
          "The payment could not be started. Payments may not be enabled yet — please try again later.",
          "পেমেন্ট শুরু করা যায়নি। পেমেন্ট এখনো চালু নাও হতে পারে — পরে আবার চেষ্টা করুন।"
        )
      );
    },
  });

  const cancelMutation = trpc.sslcommerzPayment.cancelSubscription.useMutation({
    onSuccess: async () => {
      setConfirmingCancel(false);
      await utils.sslcommerzPayment.getSubscription.invalidate();
      toast.success(t("Your subscription has been cancelled.", "আপনার সাবস্ক্রিপশন বাতিল করা হয়েছে।"));
    },
    onError: () => {
      toast.error(
        t(
          "The subscription could not be cancelled. It may already be inactive.",
          "সাবস্ক্রিপশন বাতিল করা যায়নি। এটি হয়তো আগেই নিষ্ক্রিয় আছে।"
        )
      );
    },
  });

  const handleUpgrade = (planId: number) => {
    setError(null);
    setPayingPlanId(planId);
    createPaymentMutation.mutate({ planId });
  };

  const plans = plansQuery.data?.plans ?? [];
  const paymentConfigured = plansQuery.data?.paymentConfigured === true;
  const subscription = subscriptionQuery.data?.subscription;
  const subscriptionPlan =
    subscription && "plan" in subscription ? String(subscription.plan) : null;
  const hasActivePaidSubscription =
    !!subscription && subscription.status === "active" && !!subscriptionPlan && subscriptionPlan !== "free";
  const paymentHistory = historyQuery.data?.transactions ?? [];
  const dateLocale = lang === "bn" ? "bn-BD" : "en-US";

  return (
    <div className="space-y-6 p-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold">{t("Plans and payment", "প্ল্যান ও পেমেন্ট")}</h1>
        <p className="text-muted-foreground mt-1">FIDARAR AI — {t("by WHYTRL", "WHYTRL-এর তৈরি")}</p>
      </div>

      <Tabs defaultValue="plans" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="plans">{t("Plans", "প্ল্যান")}</TabsTrigger>
          <TabsTrigger value="history">{t("History", "ইতিহাস")}</TabsTrigger>
          <TabsTrigger value="settings">{t("Settings", "সেটিংস")}</TabsTrigger>
        </TabsList>

        <TabsContent value="plans" className="space-y-6">
          {subscription && subscription.status === "active" && (
            <Card className="border-2 border-green-200 bg-green-50 dark:bg-green-950/30 dark:border-green-800">
              <CardHeader>
                <CardTitle className="text-green-900 dark:text-green-200">{t("Current subscription", "বর্তমান সাবস্ক্রিপশন")}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">{t("Plan", "প্ল্যান")}</p>
                    <p className="font-bold text-lg capitalize">{subscriptionPlan ?? subscription.status}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">{t("Status", "অবস্থা")}</p>
                    <Badge className="bg-green-600">{t("Active", "সক্রিয়")}</Badge>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">{t("Ends on", "শেষ হওয়ার তারিখ")}</p>
                    <p className="font-bold">
                      {"endDate" in subscription && subscription.endDate
                        ? new Date(subscription.endDate).toLocaleDateString(dateLocale)
                        : "—"}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {error && (
            <Card className="border-2 border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-800">
              <CardContent className="pt-6 flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                <p className="text-red-900 dark:text-red-200">{error}</p>
              </CardContent>
            </Card>
          )}

          {plansQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin" />
              {t("Loading plans...", "প্ল্যান লোড হচ্ছে...")}
            </div>
          ) : plansQuery.isError || plans.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center space-y-2">
                <AlertCircle className="w-10 h-10 mx-auto text-muted-foreground" />
                <p className="font-medium">{notEnabledMessage}</p>
                <p className="text-sm text-muted-foreground">
                  {t(
                    "You can keep using FIDARAR AI in the meantime.",
                    "এর মধ্যে আপনি FIDARAR AI ব্যবহার চালিয়ে যেতে পারেন।"
                  )}
                </p>
              </CardContent>
            </Card>
          ) : (
            <>
              {!paymentConfigured && (
                <Card className="border-2 border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800">
                  <CardContent className="pt-6 flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                    <p className="text-amber-900 dark:text-amber-200">{notEnabledMessage}</p>
                  </CardContent>
                </Card>
              )}
            <div className="grid md:grid-cols-3 gap-6">
              {plans.map((plan) => (
                <Card key={plan.id} className="relative transition-all">
                  <CardHeader>
                    <CardTitle className="capitalize">{plan.name}</CardTitle>
                    {plan.description && <CardDescription>{plan.description}</CardDescription>}
                    <div className="mt-4">
                      <span className="text-4xl font-bold">
                        {plan.currency} {plan.price}
                      </span>
                      <span className="text-muted-foreground ml-2">
                        /{plan.billingCycle === "monthly" ? t("month", "মাস") : t("year", "বছর")}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="space-y-3">
                      {(plan.features ?? []).map((feature) => (
                        <div key={feature} className="flex items-center gap-2">
                          <Check className="w-5 h-5 text-green-600 shrink-0" />
                          <span className="text-sm">{feature}</span>
                        </div>
                      ))}
                      {plan.videoLimit != null && plan.videoLimit > 0 && (
                        <div className="flex items-center gap-2">
                          <Check className="w-5 h-5 text-green-600 shrink-0" />
                          <span className="text-sm">
                            {t(`${plan.videoLimit} videos per day`, `প্রতিদিন ${plan.videoLimit}টি ভিডিও`)}
                            {plan.videoDuration ? ` · ${plan.videoDuration}s` : ""}
                            {plan.videoQuality ? ` · ${plan.videoQuality}` : ""}
                          </span>
                        </div>
                      )}
                      {plan.imageLimit != null && plan.imageLimit > 0 && (
                        <div className="flex items-center gap-2">
                          <Check className="w-5 h-5 text-green-600 shrink-0" />
                          <span className="text-sm">
                            {t(`${plan.imageLimit} images per day`, `প্রতিদিন ${plan.imageLimit}টি ছবি`)}
                          </span>
                        </div>
                      )}
                    </div>

                    {subscriptionPlan === plan.slug ? (
                      <Button variant="outline" disabled className="w-full">
                        {t("Current plan", "বর্তমান প্ল্যান")}
                      </Button>
                    ) : (
                      <Button
                        onClick={() => handleUpgrade(plan.id)}
                        disabled={payingPlanId !== null || !paymentConfigured}
                        className="w-full"
                      >
                        {!paymentConfigured ? (
                          t("Payments not enabled yet", "পেমেন্ট এখনো চালু হয়নি")
                        ) : payingPlanId === plan.id ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            {t("Processing...", "প্রক্রিয়াকরণ হচ্ছে...")}
                          </>
                        ) : (
                          t("Choose this plan", "এই প্ল্যানটি নিন")
                        )}
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="w-5 h-5" />
                {t("Payment history", "পেমেন্টের ইতিহাস")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {historyQuery.isLoading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  {t("Loading...", "লোড হচ্ছে...")}
                </div>
              ) : historyQuery.isError ? (
                <p className="text-muted-foreground text-center py-8">{notEnabledMessage}</p>
              ) : paymentHistory.length > 0 ? (
                <div className="space-y-3">
                  {paymentHistory.map((txn) => (
                    <div key={txn.id} className="flex items-center justify-between p-4 border rounded-lg">
                      <div>
                        <p className="font-semibold capitalize">
                          {txn.plan} {t("plan", "প্ল্যান")}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {new Date(txn.createdAt).toLocaleDateString(dateLocale)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold">
                          {txn.currency} {txn.amount}
                        </p>
                        <Badge variant={txn.status === "completed" ? "default" : "secondary"}>
                          {txn.status === "completed"
                            ? t("Completed", "সম্পন্ন")
                            : txn.status === "pending"
                              ? t("Pending", "অপেক্ষমাণ")
                              : txn.status === "cancelled"
                                ? t("Cancelled", "বাতিল")
                                : t("Failed", "ব্যর্থ")}
                        </Badge>
                      </div>
                    </div>
                  ))}
                  <Button asChild variant="outline" className="w-full">
                    <Link href="/payment/history">{t("See full history", "পুরো ইতিহাস দেখুন")}</Link>
                  </Button>
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-8">
                  {t("No payment history yet.", "এখনো কোনো পেমেন্টের ইতিহাস নেই।")}
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings className="w-5 h-5" />
                {t("Subscription settings", "সাবস্ক্রিপশন সেটিংস")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {hasActivePaidSubscription ? (
                confirmingCancel ? (
                  <div className="space-y-3">
                    <p className="text-sm">
                      {t(
                        "Are you sure you want to cancel your subscription?",
                        "আপনি কি নিশ্চিত যে সাবস্ক্রিপশন বাতিল করতে চান?"
                      )}
                    </p>
                    <div className="flex gap-3">
                      <Button
                        variant="destructive"
                        disabled={cancelMutation.isPending}
                        onClick={() => cancelMutation.mutate()}
                      >
                        {cancelMutation.isPending
                          ? t("Cancelling...", "বাতিল হচ্ছে...")
                          : t("Yes, cancel subscription", "হ্যাঁ, সাবস্ক্রিপশন বাতিল করুন")}
                      </Button>
                      <Button variant="outline" onClick={() => setConfirmingCancel(false)}>
                        {t("Keep subscription", "সাবস্ক্রিপশন রাখুন")}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm text-muted-foreground">
                      {t("You can cancel your subscription at any time.", "আপনি যেকোনো সময় সাবস্ক্রিপশন বাতিল করতে পারেন।")}
                    </p>
                    <Button variant="destructive" className="w-full" onClick={() => setConfirmingCancel(true)}>
                      {t("Cancel subscription", "সাবস্ক্রিপশন বাতিল করুন")}
                    </Button>
                  </div>
                )
              ) : (
                <p className="text-sm text-muted-foreground">
                  {t(
                    "You do not have an active paid subscription to cancel.",
                    "বাতিল করার মতো কোনো সক্রিয় পেইড সাবস্ক্রিপশন আপনার নেই।"
                  )}
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default Payment;
