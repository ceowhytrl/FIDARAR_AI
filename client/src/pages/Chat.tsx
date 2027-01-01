import React, { useState, useRef, useEffect } from "react";
import { Link, useRoute } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Loader2, Send, Trash2, Copy } from "lucide-react";
import { Streamdown } from "streamdown";
import { toast } from "sonner";
import { ExportButton } from "@/components/ExportButton";
import { ShareModal } from "@/components/ShareModal";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useLanguage } from "@/contexts/LanguageContext";

interface Message {
  id?: number;
  role: string;
  content: string;
}

/**
 * Chat page. Sending makes exactly ONE server call
 * (chat.sendMessage), which saves both messages and returns the reply
 * plus its mode ("live" or "demo"). Demo replies are labelled as demo.
 * Voice input is not offered here because recorded audio is not
 * transcribed or sent anywhere yet.
 */
export default function Chat() {
  const { t } = useLanguage();
  const [, params] = useRoute("/chat/:id");
  const conversationId = params?.id ? parseInt(params.id) : null;

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [personality, setPersonality] = useState("friendly");
  const [replyMode, setReplyMode] = useState<"live" | "demo" | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: messagesList, isLoading: messagesLoading, isError: messagesError } =
    trpc.chat.getMessages.useQuery(
      { conversationId: conversationId || 0 },
      { enabled: !!conversationId, retry: false }
    );

  const sendMessageMutation = trpc.chat.sendMessage.useMutation();
  const deleteConversationMutation = trpc.chat.deleteConversation.useMutation();
  const updateTitleMutation = trpc.chat.updateTitle.useMutation();

  useEffect(() => {
    if (messagesList) setMessages(messagesList);
  }, [messagesList]);

  useEffect(() => {
    const box = scrollRef.current?.parentElement; if (box) box.scrollTop = box.scrollHeight;
  }, [messages, isLoading]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || !conversationId || isLoading) return;

    const isFirstMessage = messages.length === 0;
    setIsLoading(true);
    setInput("");
    try {
      const result = await sendMessageMutation.mutateAsync({
        conversationId,
        message: text,
        personality,
      });
      setReplyMode(result.mode);
      setMessages((prev) => [
        ...prev,
        { role: "user", content: result.userMessage },
        { role: "assistant", content: result.assistantMessage },
      ]);
      if (isFirstMessage) {
        await updateTitleMutation
          .mutateAsync({ conversationId, title: text.substring(0, 50) })
          .catch(() => undefined);
      }
    } catch {
      setInput(text);
      toast.error(t("The message could not be sent. Please try again.", "বার্তা পাঠানো যায়নি। আবার চেষ্টা করুন।"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteConversation = async () => {
    if (!conversationId) return;
    try {
      await deleteConversationMutation.mutateAsync({ conversationId });
      window.location.href = "/dashboard";
    } catch {
      toast.error(t("The conversation could not be deleted.", "কথোপকথন মোছা যায়নি।"));
    }
  };

  const copyMessage = async (content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      toast.success(t("Copied.", "কপি করা হয়েছে।"));
    } catch {
      toast.error(t("Copy failed.", "কপি করা যায়নি।"));
    }
  };

  const personalityLabel = (value: string) => {
    switch (value) {
      case "professional":
        return t("Professional", "পেশাদার");
      case "teacher":
        return t("Teacher", "শিক্ষক");
      case "creative":
        return t("Creative", "সৃজনশীল");
      default:
        return t("Friendly", "বন্ধুত্বপূর্ণ");
    }
  };

  if (!conversationId) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-900">
        <div className="text-center space-y-4">
          <p className="text-slate-300">{t("No conversation selected.", "কোনো কথোপকথন বেছে নেওয়া হয়নি।")}</p>
          <Button asChild>
            <Link href="/chat">{t("Start a new chat", "নতুন চ্যাট শুরু করুন")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  const chatTitle = t("Chat", "চ্যাট");

  return (
    <div className="flex flex-col h-screen bg-gradient-to-br from-slate-900 to-slate-800">
      <div className="border-b border-slate-700 bg-slate-800 shadow-sm px-6 py-4">
        <div className="flex justify-between items-center gap-3">
          <div>
            <h1 className="text-xl font-semibold text-white">FIDARAR AI {chatTitle}</h1>
            <div className="flex items-center gap-2 mt-1">
              <p className="text-xs text-slate-400">
                {t("Assistant style:", "সহকারীর ধরন:")} {personalityLabel(personality)}
              </p>
              {replyMode === "demo" && (
                <Badge className="bg-amber-600 text-white text-xs">
                  {t("Demo mode — AI is not connected yet", "ডেমো মোড — AI এখনো যুক্ত হয়নি")}
                </Badge>
              )}
            </div>
          </div>
          <div className="flex gap-2 items-center">
            <ExportButton
              conversationId={conversationId}
              conversationTitle={chatTitle}
              messages={messages}
              isLoading={isLoading}
            />
            <ShareModal conversationId={conversationId} conversationTitle={chatTitle} />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowDeleteDialog(true)}
              className="text-red-400 hover:text-red-300 hover:bg-slate-700"
              aria-label={t("Delete conversation", "কথোপকথন মুছুন")}
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>

      <ScrollArea className="flex-1 px-6 py-8">
        <div className="space-y-4 max-w-3xl mx-auto">
          {messagesLoading ? (
            <div className="flex items-center justify-center h-32">
              <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
            </div>
          ) : messagesError ? (
            <div className="text-center py-12 space-y-4">
              <p className="text-slate-300">
                {t(
                  "This conversation could not be loaded. It may not exist, or you may need to sign in.",
                  "এই কথোপকথন লোড করা যায়নি। এটি হয়তো নেই, অথবা সাইন ইন করতে হতে পারে।"
                )}
              </p>
              <Button asChild>
                <Link href="/dashboard">{t("Go to dashboard", "ড্যাশবোর্ডে যান")}</Link>
              </Button>
            </div>
          ) : messages.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-slate-400 text-lg">{t("Start the conversation", "কথোপকথন শুরু করুন")}</p>
              <p className="text-slate-500 text-sm mt-2">
                {t("Ask FIDARAR AI anything below.", "নিচে FIDARAR AI-কে যেকোনো প্রশ্ন করুন।")}
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div key={msg.id ?? idx} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
                    msg.role === "user" ? "bg-blue-600 text-white" : "bg-slate-700 text-slate-200"
                  }`}
                >
                  <Streamdown>{msg.content}</Streamdown>
                </div>
                {msg.role === "assistant" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => copyMessage(msg.content)}
                    className="ml-2 h-auto p-1 text-slate-400 hover:text-slate-200"
                    aria-label={t("Copy message", "বার্তা কপি করুন")}
                  >
                    <Copy size={14} />
                  </Button>
                )}
              </div>
            ))
          )}
          {isLoading && (
            <div className="flex items-center gap-2 text-slate-400 text-sm">
              <Loader2 className="w-4 h-4 animate-spin" />
              {t("FIDARAR AI is replying...", "FIDARAR AI উত্তর দিচ্ছে...")}
            </div>
          )}
          <div ref={scrollRef} />
        </div>
      </ScrollArea>

      <div className="border-t border-slate-700 bg-slate-800 px-6 py-4">
        <form onSubmit={handleSendMessage} className="max-w-3xl mx-auto space-y-3">
          <div className="flex gap-2">
            <Input
              placeholder={t("Type your message...", "আপনার বার্তা লিখুন...")}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isLoading}
              className="bg-slate-700 border-slate-600 text-slate-200"
            />
            <Button type="submit" disabled={isLoading || !input.trim()} className="bg-blue-600 hover:bg-blue-700" aria-label={t("Send", "পাঠান")}>
              {isLoading ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
            </Button>
          </div>
          <Select value={personality} onValueChange={setPersonality}>
            <SelectTrigger className="w-full bg-slate-700 border-slate-600 text-slate-200">
              <SelectValue placeholder={t("Choose assistant style", "সহকারীর ধরন বেছে নিন")} />
            </SelectTrigger>
            <SelectContent className="bg-slate-700 border-slate-600">
              <SelectItem value="friendly" className="text-slate-200">{t("Friendly", "বন্ধুত্বপূর্ণ")}</SelectItem>
              <SelectItem value="professional" className="text-slate-200">{t("Professional", "পেশাদার")}</SelectItem>
              <SelectItem value="teacher" className="text-slate-200">{t("Teacher", "শিক্ষক")}</SelectItem>
              <SelectItem value="creative" className="text-slate-200">{t("Creative", "সৃজনশীল")}</SelectItem>
            </SelectContent>
          </Select>
        </form>
      </div>

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent className="bg-slate-800 border-slate-700">
          <AlertDialogTitle className="text-white">{t("Delete this conversation?", "এই কথোপকথন মুছবেন?")}</AlertDialogTitle>
          <AlertDialogDescription className="text-slate-400">
            {t("This conversation will be permanently deleted.", "এই কথোপকথনটি চিরতরে মুছে ফেলা হবে।")}
          </AlertDialogDescription>
          <div className="flex gap-2">
            <AlertDialogCancel className="bg-slate-700 text-slate-200 border-slate-600">
              {t("Cancel", "বাতিল")}
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteConversation} className="bg-red-600 hover:bg-red-700">
              {t("Delete", "মুছুন")}
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
