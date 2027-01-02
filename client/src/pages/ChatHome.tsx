import { Link, useLocation } from "wouter";
import { Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { DemoChat } from "@/components/DemoChat";
import { ChatAppShell } from "@/components/ChatAppShell";
import { StreamingChat } from "@/components/StreamingChat";
import { toast } from "sonner";

export const PENDING_MESSAGE_KEY = "fidarar-pending-first-message";

/**
 * /chat entry point. Signed-in users get the ChatGPT/Gemini-style app
 * shell with a new-chat screen (the conversation is created when the
 * first message is sent); guests get the demo chat and a login prompt.
 */
export default function ChatHome() {
  const { t, lang } = useLanguage();
  const { user, isAuthenticated, loading } = useAuth();
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const createConversation = trpc.chat.createConversation.useMutation();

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

  const nameParts = (user?.name || "").trim().split(/\s+/).filter(Boolean);
  // "MD. BAYOJID BOSTAMI" -> greet by the real first name, not "MD."
  const firstName =
    nameParts.length > 1 && /^md\.?$/i.test(nameParts[0])
      ? nameParts[1]
      : nameParts[0];
  const greeting = firstName
    ? lang === "bn"
      ? `হ্যালো, ${firstName}`
      : `Hello, ${firstName}`
    : t("Hello", "হ্যালো");

  return (
    <ChatAppShell activeConversationId={null}>
      <StreamingChat
        variant="page"
        greeting={greeting}
        onSendIntercept={async text => {
          try {
            const result = await createConversation.mutateAsync({
              title: text.substring(0, 50),
            });
            if (result && typeof result === "object" && "id" in result) {
              try {
                window.sessionStorage.setItem(PENDING_MESSAGE_KEY, text);
              } catch {
                // Storage unavailable; user can resend in the new chat.
              }
              await utils.chat.listConversations.invalidate();
              navigate(`/chat/${result.id}`);
              return true;
            }
            return false;
          } catch {
            toast.error(
              t(
                "Could not start a new chat. Please try again.",
                "নতুন চ্যাট শুরু করা যায়নি। আবার চেষ্টা করো।"
              )
            );
            return true;
          }
        }}
      />
    </ChatAppShell>
  );
}
