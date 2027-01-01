import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Check, AlertCircle } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";

type Gateway = "stripe" | "sslcommerz" | "bkash" | "nagad" | "rocket";

interface CheckoutPlan {
  id: number;
  name: string;
  description: string | null;
  price: string;
  currency: string;
  billingCycle: string;
  features: string[] | null;
}

const GATEWAYS: { value: Gateway; name: string; detailEn: string; detailBn: string }[] = [
  { value: "sslcommerz", name: "SSLCommerz", detailEn: "Cards and mobile banking via SSLCommerz", detailBn: "SSLCommerz-এর মাধ্যমে কার্ড ও মোবাইল ব্যাংকিং" },
  { value: "stripe", name: "Stripe", detailEn: "Credit or debit card via Stripe", detailBn: "Stripe-এর মাধ্যমে ক্রেডিট বা ডেবিট কার্ড" },
  { value: "bkash", name: "bKash", detailEn: "Mobile banking", detailBn: "মোবাইল ব্যাংকিং" },
  { value: "nagad", name: "Nagad", detailEn: "Mobile banking", detailBn: "মোবাইল ব্যাংকিং" },
  { value: "rocket", name: "Rocket", detailEn: "Mobile banking", detailBn: "মোবাইল ব্যাংকিং" },
];

/**
 * Checkout. Plans/prices come from the server only. After a successful
 * initiation we redirect to the gateway URL the server returns; there is
 * no local Stripe page, so a clientSecret-only response is reported
 * honestly instead of sending the user to a dead route.
 */
export default function CheckoutPage() {
  const { t } = useLanguage();
  const [selectedPlan, setSelectedPlan] = useState<number | null>(null);
  const [selectedGateway, setSelectedGateway] = useState<Gateway>("sslcommerz");
  const [error, setError] = useState("");

  const plansQuery = trpc.payment.getPlans.useQuery(undefined, { retry: false });
  const initiatePaymentMutation = trpc.payment.initiatePayment.useMutation();

  const notEnabledMessage = t(
    "Payments are not enabled yet, or this payment method is not configured. Please try again later.",
    "পেমেন্ট এখনো চালু হয়নি, অথবা এই পেমেন্ট পদ্ধতি এখনো সেটআপ করা হয়নি। পরে আবার চেষ্টা করুন।"
  );

  const handlePayment = async () => {
    if (!selectedPlan) {
      setError(t("Please select a plan.", "একটি প্ল্যান বেছে নিন।"));
      return;
    }
    setError("");
    try {
      const result = await initiatePaymentMutation.mutateAsync({
        planId: selectedPlan,
        gateway: selectedGateway,
      });
      if (result.success && result.paymentUrl) {
        window.location.href = result.paymentUrl;
        return;
      }
      // Includes the Stripe clientSecret case: no in-app card form exists,
      // so do not redirect to a non-existent /payment/stripe route.
      setError(notEnabledMessage);
    } catch {
      setError(notEnabledMessage);
    }
  };

  const plans = (plansQuery.data ?? []) as CheckoutPlan[];
  const loading = initiatePaymentMutation.isPending;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-6">
      <div className="max-w-6xl mx-auto">
        <div className="mb-12">
          <h1 className="text-4xl font-bold text-white mb-2">{t("Choose your plan", "আপনার প্ল্যান বেছে নিন")}</h1>
          <p className="text-slate-400">FIDARAR AI — {t("by WHYTRL", "WHYTRL-এর তৈরি")}</p>
        </div>

        {plansQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-slate-300">
            <Loader2 className="w-6 h-6 animate-spin" />
            {t("Loading plans...", "প্ল্যান লোড হচ্ছে...")}
          </div>
        ) : plansQuery.isError || plans.length === 0 ? (
          <Card className="bg-slate-800 border-slate-700 max-w-xl mx-auto">
            <CardContent className="py-12 text-center space-y-3">
              <AlertCircle className="w-10 h-10 mx-auto text-slate-400" />
              <p className="text-white font-medium">{t("Payments are not enabled yet", "পেমেন্ট এখনো চালু হয়নি")}</p>
              <p className="text-sm text-slate-400">
                {t(
                  "No plans are available to buy right now. When payments are set up, plans will appear here.",
                  "এখন কেনার মতো কোনো প্ল্যান নেই। পেমেন্ট সেটআপ হলে প্ল্যানগুলো এখানে দেখা যাবে।"
                )}
              </p>
              <Button asChild variant="outline">
                <Link href="/payment">{t("Go to the payment page", "পেমেন্ট পেজে যান")}</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
              {plans.map((plan: CheckoutPlan) => (
                <Card
                  key={plan.id}
                  className={`bg-slate-800 border-2 cursor-pointer transition-all ${
                    selectedPlan === plan.id
                      ? "border-purple-500 ring-2 ring-purple-500/50"
                      : "border-slate-700 hover:border-purple-500/50"
                  }`}
                  onClick={() => setSelectedPlan(plan.id)}
                >
                  <CardHeader>
                    <CardTitle className="text-white capitalize">{plan.name}</CardTitle>
                    {plan.description && <CardDescription className="text-slate-400">{plan.description}</CardDescription>}
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div>
                      <div className="text-3xl font-bold text-white">
                        {plan.currency} {plan.price}
                      </div>
                      <p className="text-sm text-slate-400">
                        {plan.billingCycle === "monthly" ? t("per month", "প্রতি মাসে") : t("per year", "প্রতি বছরে")}
                      </p>
                    </div>
                    <div className="space-y-2">
                      {(plan.features ?? []).map((feature: string, idx: number) => (
                        <div key={idx} className="flex items-center text-slate-300 text-sm">
                          <Check className="h-4 w-4 mr-2 text-green-400 shrink-0" />
                          {feature}
                        </div>
                      ))}
                    </div>
                    <div className="pt-4 border-t border-slate-700 flex items-center justify-center">
                      <RadioGroup value={selectedPlan?.toString() ?? ""}>
                        <RadioGroupItem value={plan.id.toString()} id={`plan-${plan.id}`} className="text-purple-500" />
                      </RadioGroup>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Card className="bg-slate-800 border-purple-500/20 mb-6">
              <CardHeader>
                <CardTitle className="text-white">{t("Select payment method", "পেমেন্ট পদ্ধতি বেছে নিন")}</CardTitle>
                <CardDescription className="text-slate-400">
                  {t("Only methods configured on the server will complete; others will say so.", "শুধু সার্ভারে সেটআপ করা পদ্ধতিতেই পেমেন্ট সম্পন্ন হবে; বাকিগুলোতে তা জানানো হবে।")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <RadioGroup value={selectedGateway} onValueChange={(value: string) => setSelectedGateway(value as Gateway)}>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {GATEWAYS.map((gateway) => (
                      <div key={gateway.value} className="flex items-center space-x-2 p-4 border border-slate-700 rounded-lg hover:border-purple-500 cursor-pointer">
                        <RadioGroupItem value={gateway.value} id={gateway.value} className="text-purple-500" />
                        <Label htmlFor={gateway.value} className="flex-1 cursor-pointer text-white">
                          <div className="font-semibold">{gateway.name}</div>
                          <div className="text-sm text-slate-400">{t(gateway.detailEn, gateway.detailBn)}</div>
                        </Label>
                      </div>
                    ))}
                  </div>
                </RadioGroup>
              </CardContent>
            </Card>

            {error && (
              <Alert className="bg-red-500/10 border-red-500/30 mb-6">
                <AlertDescription className="text-red-200">{error}</AlertDescription>
              </Alert>
            )}

            <Button
              onClick={handlePayment}
              disabled={!selectedPlan || loading}
              className="w-full bg-purple-600 hover:bg-purple-700 text-white py-6 text-lg"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  {t("Processing...", "প্রক্রিয়াকরণ হচ্ছে...")}
                </>
              ) : (
                t("Proceed to payment", "পেমেন্টে এগিয়ে যান")
              )}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
