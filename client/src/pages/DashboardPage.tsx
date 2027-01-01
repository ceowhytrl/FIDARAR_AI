import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import WelcomeScreen from "@/components/WelcomeScreen";
import {
  MessageSquare,
  Settings,
  LogOut,
  Menu,
  X,
  Home,
  BarChart3,
  Zap,
  Users,
  FileText,
  Bell,
  User,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";

export function DashboardPage() {
  const { t, lang } = useLanguage();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showWelcome, setShowWelcome] = useState(false);
  const [location, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const { data: user, isLoading: userLoading } = trpc.auth.me.useQuery(undefined, { retry: false });
  const conversationsQuery = trpc.chat.listConversations.useQuery(undefined, {
    retry: false,
    enabled: !!user,
  });

  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: async () => {
      utils.auth.me.setData(undefined, null);
      await utils.auth.me.invalidate();
      setLocation("/login");
    },
  });

  useEffect(() => {
    const hasSeenWelcome = localStorage.getItem("hasSeenWelcome");
    if (!hasSeenWelcome && user?.name) {
      setShowWelcome(true);
      localStorage.setItem("hasSeenWelcome", "true");
    }
  }, [user?.name]);

  const navigationItems = [
    { icon: Home, label: t("Home", "হোম"), href: "/dashboard" },
    { icon: MessageSquare, label: t("Chat", "চ্যাট"), href: "/chat" },
    { icon: BarChart3, label: t("Analytics", "বিশ্লেষণ"), href: "/analytics" },
    { icon: Zap, label: t("Models", "মডেল"), href: "/models" },
    { icon: FileText, label: t("Templates", "টেমপ্লেট"), href: "/templates" },
    { icon: Users, label: t("Community", "কমিউনিটি"), href: "/community" },
    { icon: Bell, label: t("Notifications", "নোটিফিকেশন"), href: "/notifications" },
    { icon: Settings, label: t("Settings", "সেটিংস"), href: "/profile-settings" },
  ];

  const quickActions = [
    { icon: MessageSquare, label: t("New chat", "নতুন চ্যাট"), href: "/chat", color: "purple" },
    { icon: Zap, label: t("Explore models", "মডেল দেখুন"), href: "/models", color: "blue" },
    { icon: FileText, label: t("Templates", "টেমপ্লেট"), href: "/templates", color: "green" },
    { icon: Users, label: t("Community", "কমিউনিটি"), href: "/community", color: "orange" },
  ];

  const colorClasses: Record<string, string> = {
    purple: "bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400",
    blue: "bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400",
    green: "bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400",
    orange: "bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400",
  };

  const recentConversations = [...(conversationsQuery.data ?? [])]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 5);

  const sidebarClass = sidebarOpen ? "w-64" : "w-20";

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-900">
      {showWelcome && user?.name && (
        <WelcomeScreen userName={user.name} onComplete={() => setShowWelcome(false)} />
      )}
      <aside className={`${sidebarClass} bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 transition-all duration-300 flex flex-col`}>
        <div className="p-6 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-blue-500 rounded-lg flex items-center justify-center shrink-0">
              <span className="text-white font-bold">F</span>
            </div>
            {sidebarOpen && (
              <span className="font-bold text-lg text-slate-900 dark:text-white">FIDARAR AI</span>
            )}
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            const isActive = location === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  isActive
                    ? "bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700/50"
                }`}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                {sidebarOpen && <span className="text-sm font-medium">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-700 space-y-2">
          {sidebarOpen && user && (
            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-700/50 rounded-lg">
              <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{user.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
            </div>
          )}
          {user ? (
            <Button
              onClick={() => logoutMutation.mutate()}
              disabled={logoutMutation.isPending}
              className="w-full justify-start gap-2 text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20"
              variant="ghost"
            >
              <LogOut className="w-4 h-4" />
              {sidebarOpen && (logoutMutation.isPending ? t("Signing out...", "সাইন আউট হচ্ছে...") : t("Sign out", "সাইন আউট"))}
            </Button>
          ) : (
            <Button asChild className="w-full justify-start gap-2" variant="ghost">
              <Link href="/login">
                <User className="w-4 h-4" />
                {sidebarOpen && t("Sign in", "সাইন ইন")}
              </Link>
            </Button>
          )}
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-6 py-4 flex items-center justify-between">
          <Button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            variant="ghost"
            size="icon"
            aria-label={sidebarOpen ? t("Close sidebar", "পাশের মেনু বন্ধ করুন") : t("Open sidebar", "পাশের মেনু খুলুন")}
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </Button>
          <div className="flex items-center gap-4">
            <Button asChild variant="ghost" size="icon" aria-label={t("Notifications", "নোটিফিকেশন")}>
              <Link href="/notifications">
                <Bell className="w-5 h-5" />
              </Link>
            </Button>
            <Button asChild variant="ghost" size="icon" aria-label={t("Profile settings", "প্রোফাইল সেটিংস")}>
              <Link href="/profile-settings">
                <User className="w-5 h-5" />
              </Link>
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-auto p-6">
          <div className="max-w-7xl mx-auto space-y-6">
            <div className="bg-gradient-to-r from-purple-500 to-blue-500 rounded-lg p-8 text-white">
              <h1 className="text-3xl font-bold mb-2">
                {user?.name
                  ? t(`Welcome back, ${user.name.split(" ")[0]}!`, `আবার স্বাগতম, ${user.name.split(" ")[0]}!`)
                  : t("Welcome to FIDARAR AI", "FIDARAR AI-তে স্বাগতম")}
              </h1>
              <p className="text-purple-100">
                {t("FIDARAR AI by WHYTRL — start a new chat or pick up where you left off.", "WHYTRL-এর FIDARAR AI — নতুন চ্যাট শুরু করুন বা আগের চ্যাট থেকে এগিয়ে যান।")}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <Link key={action.href + action.label} href={action.href}>
                    <Card className="p-6 hover:shadow-lg transition-shadow cursor-pointer h-full">
                      <div className={`w-12 h-12 rounded-lg flex items-center justify-center mb-4 ${colorClasses[action.color]}`}>
                        <Icon className="w-6 h-6" />
                      </div>
                      <h3 className="font-semibold text-slate-900 dark:text-white">{action.label}</h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t("Open", "খুলুন")}</p>
                    </Card>
                  </Link>
                );
              })}
            </div>

            <Card className="p-6">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-4">
                {t("Recent conversations", "সাম্প্রতিক কথোপকথন")}
              </h2>
              {userLoading || conversationsQuery.isLoading ? (
                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 py-4">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  {t("Loading...", "লোড হচ্ছে...")}
                </div>
              ) : !user ? (
                <div className="py-4 space-y-3">
                  <p className="text-slate-500 dark:text-slate-400">
                    {t("Sign in to see your conversations here.", "আপনার কথোপকথন এখানে দেখতে সাইন ইন করুন।")}
                  </p>
                  <Button asChild>
                    <Link href="/login">{t("Sign in", "সাইন ইন")}</Link>
                  </Button>
                </div>
              ) : conversationsQuery.isError ? (
                <p className="text-slate-500 dark:text-slate-400 py-4">
                  {t("Your conversations could not be loaded right now.", "আপনার কথোপকথন এখন লোড করা যাচ্ছে না।")}
                </p>
              ) : recentConversations.length === 0 ? (
                <div className="py-4 space-y-3">
                  <p className="text-slate-500 dark:text-slate-400">
                    {t("No conversations yet. Start your first chat.", "এখনো কোনো কথোপকথন নেই। প্রথম চ্যাট শুরু করুন।")}
                  </p>
                  <Button asChild>
                    <Link href="/chat">{t("New chat", "নতুন চ্যাট")}</Link>
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  {recentConversations.map((conversation) => (
                    <Link
                      key={conversation.id}
                      href={`/chat/${conversation.id}`}
                      className="flex items-center gap-4 p-4 bg-slate-50 dark:bg-slate-700/50 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                    >
                      <div className="w-10 h-10 bg-purple-100 dark:bg-purple-900/30 rounded-lg flex items-center justify-center shrink-0">
                        <MessageSquare className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-slate-900 dark:text-white truncate">{conversation.title}</p>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                          {new Date(conversation.updatedAt).toLocaleString(lang === "bn" ? "bn-BD" : "en-US")}
                        </p>
                      </div>
                      <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </main>
      </div>
    </div>
  );
}

export default DashboardPage;
