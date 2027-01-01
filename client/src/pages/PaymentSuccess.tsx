import { Link } from "wouter";
import { CheckCircle, Clock, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";

/**
 * Payment return page. It never trusts URL parameters: success is shown
 * only when the server confirms an active subscription for this account.
 * Otherwise it honestly says verification is still pending.
 */
export default function PaymentSuccess() {
  const { t, lang } = useLanguage();
  const subscription = trpc.sslcommerzPayment.getSubscription.useQuery(
    undefined,
    { retry: false, refetchOnWindowFocus: false }
  );

  const sub = subscription.data?.subscription as
    | { status?: string; plan?: string; endDate?: string | Date | null }
    | null
    | undefined;
  const isActive = sub?.status === "active" && sub?.plan !== "free";

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-10">
      <Card>
        <CardHeader className="items-center text-center">
          {isActive ? (
            <CheckCircle className="h-12 w-12 text-green-600" />
          ) : (
            <Clock className="h-12 w-12 text-muted-foreground" />
          )}
          <CardTitle>
            {subscription.isLoading
              ? t("Checking your payment…", "তোমার পেমেন্ট যাচাই করা হচ্ছে…")
              : isActive
                ? t("Payment confirmed", "পেমেন্ট নিশ্চিত হয়েছে")
                : t("Payment not confirmed yet", "পেমেন্ট এখনো নিশ্চিত হয়নি")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          {isActive ? (
            <>
              <p className="text-sm text-muted-foreground">
                {t(
                  "Your subscription is active on this account.",
                  "এই অ্যাকাউন্টে তোমার সাবস্ক্রিপশন সক্রিয় আছে।"
                )}
              </p>
              {sub?.plan && (
                <p className="font-medium capitalize">{sub.plan}</p>
              )}
              {sub?.endDate && (
                <p className="text-sm text-muted-foreground">
                  {t("Active until", "সক্রিয় থাকবে")}{" "}
                  {new Date(sub.endDate).toLocaleDateString(
                    lang === "bn" ? "bn-BD" : "en-GB"
                  )}
                </p>
              )}
            </>
          ) : (
            !subscription.isLoading && (
              <p className="text-sm text-muted-foreground">
                {t(
                  "We could not confirm an active paid subscription for this account yet. If you just paid, wait a moment and refresh. If money was taken but this page still shows this message, contact support with your transaction ID — do not pay again.",
                  "এই অ্যাকাউন্টে সক্রিয় পেইড সাবস্ক্রিপশন এখনো নিশ্চিত করা যায়নি। এইমাত্র পেমেন্ট করে থাকলে একটু অপেক্ষা করে পেজটা রিফ্রেশ করো। টাকা কেটে গেলেও এই লেখা থাকলে ট্রানজ্যাকশন আইডি নিয়ে সাপোর্টে যোগাযোগ করো — আবার পেমেন্ট করো না।"
                )}
              </p>
            )
          )}
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/">
              <Button className="min-h-11">
                <Home className="mr-2 h-4 w-4" />
                {t("Go home", "হোমে যাও")}
              </Button>
            </Link>
            <Link href="/payment">
              <Button variant="outline" className="min-h-11">
                {t("View plans", "প্ল্যান দেখো")}
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
