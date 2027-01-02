import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Link, Route, Switch, useLocation } from "wouter";
import { useEffect, useLayoutEffect } from "react";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import Chat from "./pages/Chat";
import ChatHome from "./pages/ChatHome";
import Profile from "./pages/Profile";
import ChatTemplates from "./pages/ChatTemplates";
import Analytics from "./pages/Analytics";
import { MediaGeneration } from "./pages/MediaGeneration";
import CustomAIModels from "./pages/CustomAIModels";
import VideoEditor from "./pages/VideoEditor";
import Notifications from "./pages/Notifications";
import Community from "./pages/Community";
import ModerationDashboard from "./pages/ModerationDashboard";
import Reputation from "./pages/Reputation";
import Challenges from "./pages/Challenges";
import { Payment } from "./pages/Payment";
import PaymentSuccess from "./pages/PaymentSuccess";
import PaymentFailed from "./pages/PaymentFailed";
import PaymentHistory from "./pages/PaymentHistory";
import ExportAnalytics from "./pages/ExportAnalytics";
import SharedChat from "./pages/SharedChat";
import { NotificationCenter } from "./components/NotificationCenter";
import { ReportDashboard } from "./components/ReportDashboard";
import { AnalyticsCharts } from "./components/AnalyticsCharts";
import APIRateLimitingDashboard from "./pages/APIRateLimitingDashboard";
import DashboardWidgets from "./pages/DashboardWidgets";
import { ThemeSwitcher } from "./components/ThemeSwitcher";
import { LanguageSelector } from "./components/LanguageSelector";
import AdminPanelPage from "./pages/AdminPanelPage";
import { LoginPage } from "./pages/LoginPage";
import { SignupPage } from "./pages/SignupPage";
import { ProfilePage } from "./pages/ProfilePage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { DashboardPage } from "./pages/DashboardPage";
import { OAuthCallbackPage } from "./pages/OAuthCallbackPage";
import TwoFASetupPage from "./pages/TwoFASetupPage";
import CheckoutPage from "./pages/CheckoutPage";
import PaymentHistoryPage from "./pages/PaymentHistoryPage";
import PaymentMethodsPage from "./pages/PaymentMethodsPage";
import TwoFAVerifyPage from "./pages/TwoFAVerifyPage";
import { SettingsMenu } from "./components/SettingsMenu";
import { PlatformBanner } from "./components/PlatformBanner";
import { LanguageProvider, useLanguage } from "./contexts/LanguageContext";
import TermsPage from "./pages/TermsPage";
import WebsiteBuilderPage from "./pages/WebsiteBuilderPage";
import AiAgentPage from "./pages/AiAgentPage";
import MultiAiPage from "./pages/MultiAiPage";
import ModelStatusPage from "./pages/ModelStatusPage";
import CreditsPage from "./pages/CreditsPage";
import PrivacyPage from "./pages/PrivacyPage";
import { useAuth } from "./_core/hooks/useAuth";

function ScrollToTop() {
  const [location] = useLocation();
  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
  }, []);
  useLayoutEffect(() => {
    if (window.location.hash) return;
    const toTop = () =>
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    toTop();
    const raf = requestAnimationFrame(toTop);
    const timers = [50, 150, 400].map(ms => window.setTimeout(toTop, ms));
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
    };
  }, [location]);
  return null;
}

function Router() {
  // make sure to consider if you need authentication for certain routes
  return (
    <>
    <ScrollToTop />
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/login" component={LoginPage} />
      <Route path="/signup" component={SignupPage} />
      <Route path="/forgot-password" component={ForgotPasswordPage} />
      <Route path="/dashboard" component={DashboardPage} />
      <Route path="/oauth/callback" component={OAuthCallbackPage} />
      <Route path="/2fa-setup" component={TwoFASetupPage} />
      <Route path="/checkout" component={CheckoutPage} />
      <Route path="/payment-history" component={PaymentHistoryPage} />
      <Route path="/payment-methods" component={PaymentMethodsPage} />
      <Route path="/2fa-verify" component={TwoFAVerifyPage} />
      <Route path="/profile-settings" component={ProfilePage} />
      <Route path="/chat" component={ChatHome} />
      <Route path="/chat/:id" component={Chat} />
      <Route path="/profile" component={Profile} />
      <Route path="/templates" component={ChatTemplates} />
      <Route path="/analytics" component={Analytics} />
      <Route path="/media" component={MediaGeneration} />
      <Route path="/models" component={CustomAIModels} />
      <Route path="/video-editor" component={VideoEditor} />
      <Route path="/notifications" component={Notifications} />
      <Route path="/community" component={Community} />
      <Route path="/moderation" component={ModerationDashboard} />
      <Route path="/reputation" component={Reputation} />
      <Route path="/challenges" component={Challenges} />
      <Route path="/payment" component={Payment} />
      <Route path="/pricing" component={Payment} />
      <Route path="/payment/success" component={PaymentSuccess} />
      <Route path="/payment/failed" component={PaymentFailed} />
      <Route path="/payment/history" component={PaymentHistory} />
      <Route path="/export" component={ExportAnalytics} />
      <Route path="/shared/:id" component={SharedChat} />
      <Route path="/notifications-center" component={NotificationCenter} />
      <Route path="/reports" component={ReportDashboard} />
      <Route path="/analytics-charts" component={AnalyticsCharts} />
      <Route path="/api-rate-limiting" component={APIRateLimitingDashboard} />
      <Route path="/dashboard-widgets" component={DashboardWidgets} />
      <Route path="/admin" component={AdminPanelPage} />
      <Route path="/website-builder" component={WebsiteBuilderPage} />
      <Route path="/ai-agent" component={AiAgentPage} />
      <Route path="/multi-ai" component={MultiAiPage} />
      <Route path="/model-status" component={ModelStatusPage} />
      <Route path="/credits" component={CreditsPage} />
      <Route path="/terms" component={TermsPage} />
      <Route path="/privacy" component={PrivacyPage} />
      <Route path="/404" component={NotFound} />
      {/* Final fallback route */}
      <Route component={NotFound} />
    </Switch>
    </>
  );
}

// Theme is set to light mode with elegant styling

function Header() {
  const { t } = useLanguage();
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex min-h-14 w-full max-w-6xl items-center gap-1 px-3 py-2 sm:gap-2 sm:px-4">
        <Link href="/" className="flex min-h-11 items-center gap-2">
          <img src="/favicon.svg" alt="" className="h-7 w-7 shrink-0 rounded-lg sm:h-8 sm:w-8" />
          <span className="whitespace-nowrap text-sm font-bold tracking-tight sm:text-lg">FIDARAR AI</span>
        </Link>
        <nav className="ml-2 hidden items-center gap-1 sm:flex">
          <Link href="/chat">
            <span className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium hover:bg-accent">
              {t("Chat", "চ্যাট")}
            </span>
          </Link>
          <Link href="/website-builder">
            <span className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium hover:bg-accent">
              {t("Websites", "ওয়েবসাইট")}
            </span>
          </Link>
          <Link href="/ai-agent">
            <span className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium hover:bg-accent">
              {t("AI Agent", "AI এজেন্ট")}
            </span>
          </Link>
          <Link href="/payment">
            <span className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium hover:bg-accent">
              {t("Plans", "প্ল্যান")}
            </span>
          </Link>
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          <LanguageSelector />
          <ThemeSwitcher />
          <SettingsMenu />
        </div>
      </div>
    </header>
  );
}

function Shell() {
  const [location] = useLocation();
  const { isAuthenticated, loading } = useAuth();
  const isAdmin = location === "/admin";
  // Signed-in chat routes render their own app shell (sidebar/header).
  const isChatApp =
    (location === "/chat" || location.startsWith("/chat/")) &&
    (isAuthenticated || loading);
  const hideChrome = isAdmin || isChatApp;
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {!hideChrome && <PlatformBanner />}
      {!hideChrome && <Header />}
      <main className="flex-1">
        <Router />
      </main>
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light" switchable>
        <LanguageProvider>
          <TooltipProvider>
            <Toaster />
<Shell />
          </TooltipProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
