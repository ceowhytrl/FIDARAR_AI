import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Loader2, MessageSquare, Plus } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { DemoChat } from "@/components/DemoChat";

/**
 * /chat entry point. Signed-in users get their saved conversations and
 * can start a new one; guests get the demo chat and a login prompt.
 */
export default function ChatHome() {
  const { t } = useLanguage();
  const { isAuthenticated, loading } = useAuth();
  const [, navigate] = useLocation();

  const conversations = trpc.chat.listConversations.useQuery(undefined, {
    enabled: isAuthenticated,
    retry: false,
  });
  const createConversation = trpc.chat.createConversation.useMutation({
    onSuccess: result => {
      if (result && typeof result === "object" && "id" in result) {
        navigate(`/chat/${result.id}`);
      }
    },
  });

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-8">
        <h1 className="text-2xl font-bold">{t("Chat", "চ্যাট")}</h1>
        <DemoChat />
        <p className="text-sm text-muted-foreground">
          {t(
            "Log in to save your conversations and continue them later.",
            "কথোপকথন সংরক্ষণ করে পরে চালিয়ে যেতে লগ ইন করো।"
          )}{" "}
          <Link href="/login" className="font-medium text-primary underline">
            {t("Log in", "লগ ইন")}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">
          {t("Your conversations", "তোমার কথোপকথন")}
        </h1>
        <Button
          className="min-h-11"
          disabled={createConversation.isPending}
          onClick={() =>
            createConversation.mutate({
              title: t("New conversation", "নতুন কথোপকথন"),
            })
          }
        >
          <Plus className="mr-2 h-4 w-4" />
          {t("New chat", "নতুন চ্যাট")}
        </Button>
      </div>

      {conversations.isLoading && (
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      )}
      {conversations.isError && (
        <p className="text-sm text-destructive">
          {t(
            "Could not load conversations. Please try again.",
            "কথোপকথন লোড করা যায়নি। আবার চেষ্টা করো।"
          )}
        </p>
      )}
      {conversations.data && conversations.data.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {t(
            "No conversations yet. Start your first chat.",
            "এখনো কোনো কথোপকথন নেই। প্রথম চ্যাট শুরু করো।"
          )}
        </p>
      )}
      <div className="space-y-2">
        {conversations.data?.map(conversation => (
          <Link key={conversation.id} href={`/chat/${conversation.id}`}>
            <Card className="flex min-h-11 cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-accent">
              <MessageSquare className="h-5 w-5 shrink-0 text-muted-foreground" />
              <span className="truncate font-medium">{conversation.title}</span>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
