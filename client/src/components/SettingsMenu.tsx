import React, { useState } from "react";
import {
  Menu,
  X,
  MessageSquare,
  LayoutDashboard,
  User,
  CreditCard,
  Bell,
  Users,
  Trophy,
  Moon,
  Sun,
  LogOut,
  LogIn,
  Globe,
  Bot,
  Scale,
  Activity,
  Coins,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { useTheme } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";

/**
 * Settings / navigation menu. Every item goes to a real route —
 * no dead links, no "coming soon" alerts.
 */
export const SettingsMenu: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [, navigate] = useLocation();
  const { isAuthenticated, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();

  const go = (path: string) => () => {
    setIsOpen(false);
    navigate(path);
  };

  const items = [
    { icon: MessageSquare, label: t("Chat", "চ্যাট"), action: go("/chat") },
    {
      icon: LayoutDashboard,
      label: t("Dashboard", "ড্যাশবোর্ড"),
      action: go("/dashboard"),
    },
    {
      icon: User,
      label: t("Profile settings", "প্রোফাইল সেটিংস"),
      action: go("/profile-settings"),
    },
    {
      icon: CreditCard,
      label: t("Plans & payment", "প্ল্যান ও পেমেন্ট"),
      action: go("/payment"),
    },
    {
      icon: Bell,
      label: t("Notifications", "নোটিফিকেশন"),
      action: go("/notifications"),
    },
    {
      icon: Users,
      label: t("Community", "কমিউনিটি"),
      action: go("/community"),
    },
    {
      icon: Trophy,
      label: t("Challenges", "চ্যালেঞ্জ"),
      action: go("/challenges"),
    },
    {
      icon: Globe,
      label: t("Website Builder", "ওয়েবসাইট বিল্ডার"),
      action: go("/website-builder"),
    },
    {
      icon: Bot,
      label: t("AI Agent", "AI এজেন্ট"),
      action: go("/ai-agent"),
    },
    {
      icon: Scale,
      label: t("Multi-AI Compare", "মাল্টি-AI তুলনা"),
      action: go("/multi-ai"),
    },
    {
      icon: Activity,
      label: t("Model Status", "মডেলের অবস্থা"),
      action: go("/model-status"),
    },
    {
      icon: Coins,
      label: t("Credits", "ক্রেডিট"),
      action: go("/credits"),
    },
    {
      icon: theme === "dark" ? Sun : Moon,
      label:
        theme === "dark"
          ? t("Light mode", "লাইট মোড")
          : t("Dark mode", "ডার্ক মোড"),
      action: () => {
        toggleTheme?.();
        setIsOpen(false);
      },
    },
  ];

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={t("Menu", "মেনু")}
        className="min-h-11 min-w-11"
      >
        {isOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
      </Button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-xl">
            <div className="max-h-96 overflow-y-auto py-1">
              {items.map(item => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    onClick={item.action}
                    className="flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent hover:text-accent-foreground"
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span className="text-sm font-medium">{item.label}</span>
                  </button>
                );
              })}
              <div className="my-1 border-t border-border" />
              {isAuthenticated ? (
                <button
                  onClick={async () => {
                    setIsOpen(false);
                    await logout();
                    navigate("/");
                  }}
                  className="flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                  <LogOut className="h-5 w-5 shrink-0" />
                  <span className="text-sm font-medium">
                    {t("Log out", "লগ আউট")}
                  </span>
                </button>
              ) : (
                <button
                  onClick={go("/login")}
                  className="flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                  <LogIn className="h-5 w-5 shrink-0" />
                  <span className="text-sm font-medium">
                    {t("Log in", "লগ ইন")}
                  </span>
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
