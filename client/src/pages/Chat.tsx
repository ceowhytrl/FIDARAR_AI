import React, { useState } from "react";
import { Link, useRoute } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ExportButton } from "@/components/ExportButton";
import { ShareModal } from "@/components/ShareModal";
import { StreamingChat } from "@/components/StreamingChat";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/_core/hooks/useAuth";
import { ChatAppShell } from "@/components/ChatAppShell";
import { PENDING_MESSAGE_KEY } from "@/pages/ChatHome";

/**
 * Saved-conversation chat page. Replies stream token by token via
 * /api/chat/stream (ownership checked server-side, both messages
 * saved). Guests without a conversation get an honest prompt instead
 * of a broken page.
 */
export default function Chat() {
  const { t } = useLanguage();
  const { isAuthenticated } = useAuth();
  const [pendingMessage] = useState<string | undefined>(() => {
    try {
      const value = window.sessionStorage.getItem(PENDING_MESSAGE_KEY);
      if (value) window.sessionStorage.removeItem(PENDING_MESSAGE_KEY);
      return value ?? undefined;
    } catch {
      return undefined;
    }
  });
  const [, params] = useRoute("/chat/:id");
  const conversationId = params?.id ? parseInt(params.id) : null;

  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [personality, setPersonality] = useState("friendly");

  const {
    data: messagesList,
    isLoading: messagesLoading,
    isError: messagesError,
  } = trpc.chat.getMessages.useQuery(
    { conversationId: conversationId || 0 },
    { enabled: !!conversationId, retry: false }
  );

  const deleteConversationMutation =
    trpc.chat.deleteConversation.useMutation();
  const updateTitleMutation = trpc.chat.updateTitle.useMutation();

  const handleDeleteConversation = async () => {
    if (!conversationId) return;
    try {
      await deleteConversationMutation.mutateAsync({ conversationId });
      window.location.href = "/chat";
    } catch {
      toast.error(
        t(
          "The conversation could not be deleted.",
          "কথোপকথন মোছা যায়নি।"
        )
      );
    }
  };

  if (!conversationId) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="space-y-4 text-center">
          <p className="text-muted-foreground">
            {t("No conversation selected.", "কোনো কথোপকথন বেছে নেওয়া হয়নি।")}
          </p>
          <Button asChild className="min-h-11">
            <Link href="/chat">{t("Start a new chat", "নতুন চ্যাট শুরু করো")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  const chatTitle = t("Chat", "চ্যাট");
  const initialMessages = (messagesList ?? [])
    .filter(
      (msg): msg is typeof msg & { role: "user" | "assistant" } =>
        msg.role === "user" || msg.role === "assistant"
    )
    .map(msg => ({ role: msg.role, content: msg.content }));

  const content = (
    <div
      className={
        isAuthenticated
          ? "mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col"
          : "mx-auto flex h-[calc(100dvh-4rem)] w-full max-w-4xl flex-col"
      }
    >
      <div className="border-b border-border px-4 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!isAuthenticated && (
            <h1 className="text-xl font-semibold">FIDARAR AI {chatTitle}</h1>
          )}
          <div className="flex items-center gap-1.5">
            <ExportButton
              conversationId={conversationId}
              conversationTitle={chatTitle}
              messages={messagesList ?? []}
              isLoading={messagesLoading}
            />
            <ShareModal
              conversationId={conversationId}
              conversationTitle={chatTitle}
            />
            <Button
              variant="ghost"
              size="icon"
              className="min-h-11 min-w-11 text-destructive"
              onClick={() => setShowDeleteDialog(true)}
              aria-label={t("Delete conversation", "কথোপকথন মুছো")}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {t("Assistant style:", "সহকারীর ধরন:")}
          </span>
          <Select value={personality} onValueChange={setPersonality}>
            <SelectTrigger
              className="min-h-11 w-44"
              aria-label={t("Choose assistant style", "সহকারীর ধরন বেছে নাও")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="friendly">
                {t("Friendly", "বন্ধুত্বপূর্ণ")}
              </SelectItem>
              <SelectItem value="professional">
                {t("Professional", "পেশাদার")}
              </SelectItem>
              <SelectItem value="teacher">{t("Teacher", "শিক্ষক")}</SelectItem>
              <SelectItem value="creative">
                {t("Creative", "সৃজনশীল")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {messagesLoading ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : messagesError ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
          <p className="text-muted-foreground">
            {t(
              "This conversation could not be loaded. It may not exist, or you may need to sign in.",
              "এই কথোপকথন লোড করা যায়নি। এটি হয়তো নেই, অথবা সাইন ইন করতে হতে পারে।"
            )}
          </p>
          <div className="flex gap-2">
            <Button asChild className="min-h-11">
              <Link href="/chat">{t("Go to chat", "চ্যাটে যাও")}</Link>
            </Button>
            <Button asChild variant="outline" className="min-h-11">
              <Link href="/login">{t("Log in", "লগ ইন")}</Link>
            </Button>
          </div>
        </div>
      ) : (
        <StreamingChat
          variant="page"
          conversationId={conversationId}
          personality={personality}
          initialMessages={initialMessages}
          autoSendText={
            initialMessages.length === 0 ? pendingMessage : undefined
          }
          onFirstExchange={firstUserText => {
            void updateTitleMutation
              .mutateAsync({
                conversationId,
                title: firstUserText.substring(0, 50),
              })
              .catch(() => undefined);
          }}
        />
      )}

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogTitle>
            {t("Delete this conversation?", "এই কথোপকথন মুছবে?")}
          </AlertDialogTitle>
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
              onClick={handleDeleteConversation}
              className="min-h-11 bg-destructive text-destructive-foreground"
            >
              {t("Delete", "মুছো")}
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );

  if (isAuthenticated) {
    return (
      <ChatAppShell activeConversationId={conversationId}>
        {content}
      </ChatAppShell>
    );
  }
  return content;
}
