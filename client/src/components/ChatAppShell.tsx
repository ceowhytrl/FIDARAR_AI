import React, { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Bot,
  Coins,
  CreditCard,
  Globe,
  GraduationCap,
  LayoutTemplate,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  MoreHorizontal,
  Pencil,
  Plus,
  Scale,
  Sun,
  Trash2,
  Trophy,
  User,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTheme } from "@/contexts/ThemeContext";
import { LanguageSelector } from "@/components/LanguageSelector";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface ConversationItem {
  id: number;
  title: string;
  updatedAt: string | Date;
}

/** Group conversations like ChatGPT/Gemini: Today, Yesterday, … */
export function groupConversations<T extends ConversationItem>(
  items: T[],
  now = new Date()
): { key: string; items: T[] }[] {
  const startOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = startOfDay(now);
  const day = 24 * 60 * 60 * 1000;
  const buckets: Record<string, T[]> = {
    today: [],
    yesterday: [],
    week: [],
    month: [],
    older: [],
  };
  for (const item of items) {
    const t = startOfDay(new Date(item.updatedAt));
    if (t >= today) buckets.today.push(item);
    else if (t >= today - day) buckets.yesterday.push(item);
    else if (t >= today - 7 * day) buckets.week.push(item);
    else if (t >= today - 30 * day) buckets.month.push(item);
    else buckets.older.push(item);
  }
  return Object.entries(buckets)
    .filter(([, list]) => list.length > 0)
    .map(([key, list]) => ({ key, items: list }));
}

const GROUP_LABELS: Record<string, [string, string]> = {
  today: ["Today", "আজ"],
  yesterday: ["Yesterday", "গতকাল"],
  week: ["Previous 7 days", "গত ৭ দিন"],
  month: ["Previous 30 days", "গত ৩০ দিন"],
  older: ["Older", "আগের"],
};

/**
 * ChatGPT/Gemini-style app shell for signed-in users: conversation
 * sidebar (drawer on mobile), slim header with profile menu, and the
 * chat area. FIDARAR identity, EN/বাংলা, light/dark.
 */
export function ChatAppShell({
  activeConversationId,
  children,
}: {
  activeConversationId?: number | null;
  children: React.ReactNode;
}) {
  const { t } = useLanguage();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [location, navigate] = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [renaming, setRenaming] = useState<ConversationItem | null>(null);
  const [renameText, setRenameText] = useState("");
  const [deleting, setDeleting] = useState<ConversationItem | null>(null);
  const utils = trpc.useUtils();

  const conversations = trpc.chat.listConversations.useQuery(undefined, {
    retry: false,
  });
  const groups = useMemo(
    () => groupConversations(conversations.data ?? []),
    [conversations.data]
  );

  const updateTitle = trpc.chat.updateTitle.useMutation({
    onSuccess: () => utils.chat.listConversations.invalidate(),
  });
  const deleteConversation = trpc.chat.deleteConversation.useMutation({
    onSuccess: () => utils.chat.listConversations.invalidate(),
  });

  const featureLinks = [
    { icon: Globe, label: t("Website Builder", "ওয়েবসাইট বিল্ডার"), href: "/website-builder" },
    { icon: Bot, label: t("AI Agent", "AI এজেন্ট"), href: "/ai-agent" },
    { icon: Scale, label: t("Compare models", "মডেল তুলনা"), href: "/multi-ai" },
    { icon: LayoutTemplate, label: t("Templates", "টেমপ্লেট"), href: "/templates" },
    { icon: GraduationCap, label: t("Learn with AI", "AI দিয়ে শেখো"), href: "/chat" },
    { icon: Users, label: t("Community", "কমিউনিটি"), href: "/community" },
    { icon: Trophy, label: t("Challenges", "চ্যালেঞ্জ"), href: "/challenges" },
    { icon: Coins, label: t("Credits", "ক্রেডিট"), href: "/credits" },
    { icon: CreditCard, label: t("Plans", "প্ল্যান"), href: "/payment" },
  ];

  const go = (path: string) => {
    setDrawerOpen(false);
    setProfileOpen(false);
    setMenuFor(null);
    navigate(path);
  };

  const sidebar = (
    <div className="flex h-full min-h-0 flex-col bg-muted/40">
      <div className="flex items-center gap-2 px-3 pb-2 pt-3">
        <img src="/favicon.svg" alt="" className="h-8 w-8 rounded-lg" />
        <span className="text-base font-bold tracking-tight">FIDARAR AI</span>
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto min-h-11 min-w-11 lg:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-label={t("Close menu", "মেনু বন্ধ করো")}
        >
          <X className="h-5 w-5" />
        </Button>
      </div>
      <div className="px-3 pb-3">
        <Button
          className="min-h-11 w-full justify-start text-base"
          onClick={() => go("/chat")}
        >
          <Plus className="mr-2 h-5 w-5" />
          {t("New chat", "নতুন চ্যাট")}
        </Button>
      </div>

      <nav
        className="min-h-0 flex-1 overflow-y-auto px-2 pb-2"
        aria-label={t("Your conversations", "তোমার কথোপকথন")}
      >
        {conversations.isLoading && (
          <div className="flex justify-center py-6">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        )}
        {conversations.isError && (
          <p className="px-2 py-3 text-sm text-destructive">
            {t(
              "Could not load conversations.",
              "কথোপকথন লোড করা যায়নি।"
            )}
          </p>
        )}
        {conversations.data && conversations.data.length === 0 && (
          <p className="px-2 py-3 text-sm text-muted-foreground">
            {t(
              "No conversations yet. Start your first chat.",
              "এখনো কোনো কথোপকথন নেই। প্রথম চ্যাট শুরু করো।"
            )}
          </p>
        )}
        {groups.map(group => (
          <div key={group.key} className="mb-3">
            <p className="px-2 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t(...GROUP_LABELS[group.key])}
            </p>
            {group.items.map(conversation => {
              const active = conversation.id === activeConversationId;
              return (
                <div key={conversation.id} className="relative">
                  <div
                    className={`flex min-h-11 items-center gap-1 rounded-lg pr-1 transition-colors ${
                      active ? "bg-accent" : "hover:bg-accent/70"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => go(`/chat/${conversation.id}`)}
                      className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-2 text-left"
                    >
                      <MessageSquare className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="truncate text-[15px]">
                        {conversation.title}
                      </span>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="min-h-11 min-w-11 shrink-0"
                      aria-label={t("Conversation options", "কথোপকথনের অপশন")}
                      onClick={() =>
                        setMenuFor(menuFor === conversation.id ? null : conversation.id)
                      }
                    >
                      <MoreHorizontal className="h-5 w-5" />
                    </Button>
                  </div>
                  {menuFor === conversation.id && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setMenuFor(null)}
                      />
                      <div className="absolute right-1 top-11 z-50 w-48 overflow-hidden rounded-lg border border-border bg-popover py-1 text-popover-foreground shadow-xl">
                        <button
                          type="button"
                          className="flex min-h-11 w-full items-center gap-3 px-4 text-left hover:bg-accent"
                          onClick={() => {
                            setMenuFor(null);
                            setRenaming(conversation);
                            setRenameText(conversation.title);
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                          <span className="text-sm font-medium">
                            {t("Rename", "নাম বদলাও")}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="flex min-h-11 w-full items-center gap-3 px-4 text-left text-destructive hover:bg-accent"
                          onClick={() => {
                            setMenuFor(null);
                            setDeleting(conversation);
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                          <span className="text-sm font-medium">
                            {t("Delete", "মুছো")}
                          </span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-border px-2 py-2">
        <div className="grid grid-cols-2 gap-0.5">
          {featureLinks.map(link => {
            const Icon = link.icon;
            return (
              <button
                key={link.label}
                type="button"
                onClick={() => go(link.href)}
                className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-left transition-colors hover:bg-accent"
              >
                <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="text-[13px] font-medium leading-tight">{link.label}</span>
              </button>
            );
          })}
        </div>
        <p className="px-2 pb-1 pt-2 text-xs text-muted-foreground">
          FIDARAR AI {t("by", "—")} WHYTRL
        </p>
      </div>
    </div>
  );

  const initial = (user?.name || user?.email || "F").trim().charAt(0).toUpperCase();

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside className="hidden w-72 shrink-0 border-r border-border lg:block">
        {sidebar}
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-[85vw] max-w-xs border-r border-border bg-background shadow-xl">
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-14 items-center gap-1 border-b border-border px-2 py-1.5 sm:px-3">
          <Button
            variant="ghost"
            size="icon"
            className="min-h-11 min-w-11 lg:hidden"
            onClick={() => setDrawerOpen(true)}
            aria-label={t("Open menu", "মেনু খোলো")}
          >
            <Menu className="h-6 w-6" />
          </Button>
          <span className="truncate text-base font-bold tracking-tight sm:text-lg">
            FIDARAR AI
          </span>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            <LanguageSelector />
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen(!profileOpen)}
                aria-label={t("Profile menu", "প্রোফাইল মেনু")}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-purple-600 to-blue-600 text-base font-bold text-white"
              >
                {initial}
              </button>
              {profileOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setProfileOpen(false)}
                  />
                  <div className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-lg border border-border bg-popover py-1 text-popover-foreground shadow-xl">
                    <div className="border-b border-border px-4 py-3">
                      <p className="truncate text-sm font-semibold">
                        {user?.name || t("My account", "আমার অ্যাকাউন্ট")}
                      </p>
                      {user?.email && (
                        <p className="truncate text-xs text-muted-foreground">
                          {user.email}
                        </p>
                      )}
                    </div>
                    {[
                      { icon: User, label: t("Profile settings", "প্রোফাইল সেটিংস"), action: () => go("/profile-settings") },
                      { icon: CreditCard, label: t("Plans", "প্ল্যান"), action: () => go("/payment") },
                      { icon: Coins, label: t("Credits", "ক্রেডিট"), action: () => go("/credits") },
                      {
                        icon: theme === "dark" ? Sun : Moon,
                        label: theme === "dark" ? t("Light mode", "লাইট মোড") : t("Dark mode", "ডার্ক মোড"),
                        action: () => {
                          toggleTheme?.();
                          setProfileOpen(false);
                        },
                      },
                    ].map(item => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={item.action}
                          className="flex min-h-11 w-full items-center gap-3 px-4 text-left hover:bg-accent"
                        >
                          <Icon className="h-5 w-5 shrink-0" />
                          <span className="text-sm font-medium">{item.label}</span>
                        </button>
                      );
                    })}
                    <div className="my-1 border-t border-border" />
                    <button
                      type="button"
                      onClick={async () => {
                        setProfileOpen(false);
                        await logout();
                        navigate("/");
                      }}
                      className="flex min-h-11 w-full items-center gap-3 px-4 text-left hover:bg-accent"
                    >
                      <LogOut className="h-5 w-5 shrink-0" />
                      <span className="text-sm font-medium">
                        {t("Log out", "লগ আউট")}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="flex min-h-0 flex-1 flex-col">{children}</main>
      </div>

      {/* Rename dialog */}
      <AlertDialog open={!!renaming} onOpenChange={open => !open && setRenaming(null)}>
        <AlertDialogContent>
          <AlertDialogTitle>{t("Rename conversation", "কথোপকথনের নাম বদলাও")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("Give this conversation a new name.", "এই কথোপকথনের নতুন নাম দাও।")}
          </AlertDialogDescription>
          <input
            value={renameText}
            onChange={e => setRenameText(e.target.value)}
            className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-base outline-none focus:ring-2 focus:ring-ring"
            aria-label={t("Conversation name", "কথোপকথনের নাম")}
          />
          <div className="flex gap-2">
            <AlertDialogCancel className="min-h-11">
              {t("Cancel", "বাতিল")}
            </AlertDialogCancel>
            <AlertDialogAction
              className="min-h-11"
              disabled={!renameText.trim() || updateTitle.isPending}
              onClick={async () => {
                if (!renaming) return;
                try {
                  await updateTitle.mutateAsync({
                    conversationId: renaming.id,
                    title: renameText.trim().substring(0, 100),
                  });
                  setRenaming(null);
                } catch {
                  toast.error(t("Could not rename.", "নাম বদলানো যায়নি।"));
                }
              }}
            >
              {t("Save", "সংরক্ষণ")}
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete dialog */}
      <AlertDialog open={!!deleting} onOpenChange={open => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogTitle>{t("Delete this conversation?", "এই কথোপকথন মুছবে?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t(
              "This conversation will be permanently deleted.",
              "এই কথোপকথনটি চিরতরে মুছে ফেলা হবে।"
            )}
          </AlertDialogDescription>
          <div className="flex gap-2">
            <AlertDialogCancel className="min-h-11">
              {t("Cancel", "বাতিল")}
            </AlertDialogCancel>
            <AlertDialogAction
              className="min-h-11 bg-destructive text-destructive-foreground"
              onClick={async () => {
                if (!deleting) return;
                const wasActive = deleting.id === activeConversationId;
                try {
                  await deleteConversation.mutateAsync({
                    conversationId: deleting.id,
                  });
                  setDeleting(null);
                  if (wasActive) navigate("/chat");
                } catch {
                  toast.error(
                    t("The conversation could not be deleted.", "কথোপকথন মোছা যায়নি।")
                  );
                }
              }}
            >
              {t("Delete", "মুছো")}
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
