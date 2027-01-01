import React, { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Loader2, Send } from "lucide-react";
import { Streamdown } from "streamdown";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/**
 * Homepage / guest chat. Answers live when an AI key is configured on
 * the server; otherwise every reply is clearly labelled demo mode.
 */
export function DemoChat() {
  const { t } = useLanguage();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<"live" | "demo" | "error" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const status = trpc.system.status.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });
  const demoMessage = trpc.chat.demoMessage.useMutation();

  const aiMode = mode ?? status.data?.ai ?? null;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || demoMessage.isPending) return;
    setError(null);
    setInput("");
    const history = messages.slice(-10);
    setMessages(prev => [...prev, { role: "user", content: text }]);
    try {
      const result = await demoMessage.mutateAsync({ message: text, history });
      setMode(result.mode);
      setMessages(prev => [
        ...prev,
        { role: "assistant", content: result.assistantMessage },
      ]);
    } catch {
      setError(
        t(
          "Could not reach the server. Please try again.",
          "সার্ভারে পৌঁছানো যায়নি। আবার চেষ্টা করো।"
        )
      );
    } finally {
      // Scroll only the chat box, never the whole page.
      requestAnimationFrame(() => {
        const box = scrollRef.current?.parentElement;
        if (box) box.scrollTop = box.scrollHeight;
      });
    }
  };

  return (
    <div className="w-full rounded-2xl border border-border bg-card text-card-foreground shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <span className="font-semibold">FIDARAR AI</span>
        {aiMode === "demo" && (
          <Badge variant="secondary">{t("Demo mode", "ডেমো মোড")}</Badge>
        )}
        {aiMode === "live" && (
          <Badge>{t("Live AI", "লাইভ AI")}</Badge>
        )}
      </div>

      <div className="max-h-96 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {t(
              "Ask anything — in English or Bangla.",
              "যেকোনো কিছু জিজ্ঞেস করো — বাংলায় বা ইংরেজিতে।"
            )}
          </p>
        )}
        {messages.map((message, index) => (
          <div
            key={index}
            className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                message.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-foreground"
              }`}
            >
              {message.role === "assistant" ? (
                <Streamdown>{message.content}</Streamdown>
              ) : (
                message.content
              )}
            </div>
          </div>
        ))}
        {demoMessage.isPending && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("Thinking…", "ভাবছি…")}
          </div>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div ref={scrollRef} />
      </div>

      <form
        onSubmit={send}
        className="flex items-center gap-2 border-t border-border p-3"
      >
        <Input
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder={t("Ask FIDARAR AI…", "FIDARAR AI-কে জিজ্ঞেস করো…")}
          className="min-h-11 flex-1"
          aria-label={t("Your message", "তোমার বার্তা")}
        />
        <Button
          type="submit"
          size="icon"
          className="min-h-11 min-w-11 shrink-0"
          disabled={demoMessage.isPending || !input.trim()}
          aria-label={t("Send", "পাঠাও")}
        >
          <Send className="h-5 w-5" />
        </Button>
      </form>
    </div>
  );
}
