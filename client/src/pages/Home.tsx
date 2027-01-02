import { Link, useLocation } from "wouter";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Brain,
  MessageSquare,
  GraduationCap,
  Users,
  Trophy,
  CreditCard,
  LayoutTemplate,
  Globe,
  Bot,
  Scale,
  Coins,
  LayoutDashboard,
} from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { DemoChat } from "@/components/DemoChat";

export default function Home() {
  const { user, isAuthenticated, loading } = useAuth();
  const { t } = useLanguage();
  const [, navigate] = useLocation();

  // Signed-in users go straight to the chat app, like ChatGPT/Gemini —
  // the marketing landing page is for guests.
  useEffect(() => {
    if (!loading && isAuthenticated) navigate("/chat", { replace: true });
  }, [loading, isAuthenticated, navigate]);

  if (loading || isAuthenticated) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const features = [
    {
      icon: MessageSquare,
      title: t("AI chat", "AI চ্যাট"),
      description: t(
        "Chat in English or Bangla and save your conversations.",
        "বাংলা বা ইংরেজিতে চ্যাট করো, কথোপকথন সংরক্ষণ করো।"
      ),
      href: "/chat",
    },
    {
      icon: LayoutTemplate,
      title: t("Templates", "টেমপ্লেট"),
      description: t(
        "Reusable prompts for study, writing, and work.",
        "পড়াশোনা, লেখা আর কাজের জন্য তৈরি প্রম্পট।"
      ),
      href: "/templates",
    },
    {
      icon: GraduationCap,
      title: t("Learn with AI", "AI দিয়ে শেখো"),
      description: t(
        "Step-by-step help for school, college, and coding.",
        "স্কুল, কলেজ আর কোডিংয়ে ধাপে ধাপে সাহায্য।"
      ),
      href: "/chat",
    },
    {
      icon: Users,
      title: t("Community", "কমিউনিটি"),
      description: t(
        "Share ideas and learn together with other users.",
        "অন্য ব্যবহারকারীদের সঙ্গে ধারণা ভাগ করে একসাথে শেখো।"
      ),
      href: "/community",
    },
    {
      icon: Trophy,
      title: t("Challenges", "চ্যালেঞ্জ"),
      description: t(
        "Join challenges and climb the leaderboard.",
        "চ্যালেঞ্জে যোগ দিয়ে লিডারবোর্ডে এগিয়ে যাও।"
      ),
      href: "/challenges",
    },
    {
      icon: Globe,
      title: t("Websites", "ওয়েবসাইট"),
      description: t(
        "Describe a site and AI builds it for you.",
        "বর্ণনা দাও, AI ওয়েবসাইট বানিয়ে দেবে।"
      ),
      href: "/website-builder",
    },
    {
      icon: Bot,
      title: t("AI Agent", "AI এজেন্ট"),
      description: t(
        "Give a task, watch it finish step by step.",
        "কাজ দাও, ধাপে ধাপে শেষ হতে দেখো।"
      ),
      href: "/ai-agent",
    },
    {
      icon: Scale,
      title: t("Compare", "তুলনা"),
      description: t(
        "Compare FIDARAR model answers side by side.",
        "FIDARAR মডেলের উত্তর পাশাপাশি তুলনা করো।"
      ),
      href: "/multi-ai",
    },
    {
      icon: Coins,
      title: t("Credits", "ক্রেডিট"),
      description: t(
        "Daily credits and what each feature costs.",
        "দৈনিক ক্রেডিট আর ফিচারের খরচ।"
      ),
      href: "/credits",
    },
    {
      icon: LayoutDashboard,
      title: t("Dashboard", "ড্যাশবোর্ড"),
      description: t(
        "Your chats, usage, and account in one place.",
        "তোমার চ্যাট, ব্যবহার আর অ্যাকাউন্ট এক জায়গায়।"
      ),
      href: "/dashboard",
    },
    {
      icon: CreditCard,
      title: t("Plans", "প্ল্যান"),
      description: t(
        "Start free. Upgrade only when you need more.",
        "ফ্রি দিয়ে শুরু করো। দরকার হলেই আপগ্রেড করো।"
      ),
      href: "/payment",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-10 px-4 py-8 sm:py-12">
      <section className="space-y-4 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-blue-600">
          <Brain className="h-8 w-8 text-white" />
        </div>
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          FIDARAR AI
        </h1>
        <p className="mx-auto max-w-2xl text-lg text-muted-foreground">
          {t(
            "Your AI assistant by WHYTRL — ask, learn, and create in English and Bangla.",
            "WHYTRL-এর AI সহায়ক — বাংলা ও ইংরেজিতে জিজ্ঞেস করো, শেখো, তৈরি করো।"
          )}
        </p>
        {isAuthenticated ? (
          <p className="text-[11px] leading-snug text-muted-foreground sm:text-sm">
            {t("Welcome back", "আবার স্বাগতম")}
            {user?.name ? `, ${user.name}` : ""}.
          </p>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link href="/signup">
              <Button className="min-h-11 px-6">
                {t("Get started free", "ফ্রি শুরু করো")}
              </Button>
            </Link>
            <Link href="/login">
              <Button variant="outline" className="min-h-11 px-6">
                {t("Log in", "লগ ইন")}
              </Button>
            </Link>
          </div>
        )}
      </section>

      <section className="mx-auto w-full max-w-2xl">
        <DemoChat />
      </section>

      <section
        className="grid grid-cols-3 gap-2 sm:gap-4"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
        }}
      >
        {features.map(feature => {
          const Icon = feature.icon;
          return (
            <Link key={feature.title} href={feature.href} className="min-w-0">
              <Card className="h-full min-w-0 cursor-pointer space-y-1.5 overflow-hidden p-2 transition-colors hover:bg-accent sm:space-y-2 sm:p-5">
                <Icon className="h-5 w-5 text-primary sm:h-7 sm:w-7" />
                <h2
                  className="font-semibold leading-tight tracking-tight sm:text-base"
                  style={{ fontSize: "clamp(10px, 2.7vw, 14px)" }}
                >
                  {feature.title}
                </h2>
                <p className="text-[11px] leading-snug text-muted-foreground sm:text-sm">
                  {feature.description}
                </p>
              </Card>
            </Link>
          );
        })}
      </section>

      <footer className="space-y-2 border-t border-border pt-6 text-center text-sm text-muted-foreground">
        <p>
          FIDARAR AI {t("by", "—")}{" "}
<span className="font-medium text-foreground">WHYTRL</span>
        </p>
        <p className="space-x-4">
          <Link href="/terms" className="underline">
            {t("Terms", "শর্তাবলি")}
          </Link>
          <Link href="/privacy" className="underline">
            {t("Privacy", "গোপনীয়তা")}
          </Link>
          <Link href="/payment" className="underline">
            {t("Plans", "প্ল্যান")}
          </Link>
        </p>
      </footer>
    </div>
  );
}
