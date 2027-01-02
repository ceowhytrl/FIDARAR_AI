import React, { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Check,
  Copy,
  Globe,
  Loader2,
  RotateCcw,
  Send,
  Square,
} from "lucide-react";
import { Streamdown } from "streamdown";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { ModelSelector, useModelVariant } from "@/components/ModelSelector";

export interface StreamingChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface StreamingChatProps {
  /** Saved conversation id; omit for guest chat. */
  conversationId?: number;
  personality?: string;
  initialMessages?: StreamingChatMessage[];
  /** Called after the first successful exchange (e.g. set chat title). */
  onFirstExchange?: (firstUserText: string) => void;
  /** "card" = homepage card look, "page" = full-height chat page look. */
  variant?: "card" | "page";
}

/**
 * Professional streaming chat, shared by the homepage guest chat and
 * the saved-conversation page. Token-by-token replies with Stop,
 * Copy, Regenerate, inline Retry, suggested prompts, auto-growing
 * textarea (Enter sends, Shift+Enter adds a line), and auto-scroll
 * only while the reader is near the bottom.
 */
export function StreamingChat({
  conversationId,
  personality,
  initialMessages,
  onFirstExchange,
  variant = "card",
}: StreamingChatProps) {
  const { t, lang } = useLanguage();
  const model = useModelVariant();
  const [messages, setMessages] = useState<StreamingChatMessage[]>(
    initialMessages ?? []
  );
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [searching, setSearching] = useState(false);
  const [mode, setMode] = useState<"live" | "demo" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const nearBottomRef = useRef(true);
  const firstExchangeDone = useRef((initialMessages?.length ?? 0) > 0);

  const status = trpc.system.status.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });
  const aiMode = mode ?? status.data?.ai ?? null;

  // Load saved messages once they arrive (saved-conversation page).
  const initialKey = initialMessages
    ? initialMessages.map(m => `${m.role}:${m.content}`).join("|")
    : "";
  const loadedKeyRef = useRef("");
  useEffect(() => {
    if (
      initialMessages &&
      initialMessages.length > 0 &&
      loadedKeyRef.current !== initialKey &&
      !streaming
    ) {
      loadedKeyRef.current = initialKey;
      setMessages(initialMessages);
      firstExchangeDone.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialKey]);

  const scrollToBottom = () => {
    const box = boxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  };

  useEffect(() => {
    if (nearBottomRef.current) scrollToBottom();
  }, [messages, streaming]);

  const autoGrow = () => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  };

  useEffect(autoGrow, [input]);

  const suggestions =
    lang === "bn"
      ? [
          "আমাকে সহজ বাংলায় AI কী বুঝিয়ে দাও",
          "পরীক্ষার জন্য পড়ার একটা পরিকল্পনা বানাও",
          "একটা ছোট ব্যবসার আইডিয়া দাও",
          "ইংরেজিতে নিজের পরিচয় লিখতে সাহায্য করো",
        ]
      : [
          "Explain what AI is in simple words",
          "Make me a study plan for my exams",
          "Give me a small business idea",
          "Help me write an introduction about myself",
        ];

  /**
   * Stream one reply. `baseMessages` is the conversation shown before
   * this reply; the assistant bubble is appended and filled token by
   * token. On error the user message stays and Retry is offered.
   */
  const streamReply = async (
    userText: string,
    baseMessages: StreamingChatMessage[],
    regenerate: boolean
  ) => {
    setError(null);
    setSearching(false);
    setStreaming(true);
    nearBottomRef.current = true;
    setMessages([...baseMessages, { role: "assistant", content: "" }]);
    const controller = new AbortController();
    abortRef.current = controller;
    let received = "";
    try {
      const response = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "include",
        signal: controller.signal,
        body: JSON.stringify({
          message: userText,
          history: conversationId
            ? undefined
            : baseMessages
                .slice(0, -1)
                .filter(m => m.content.trim().length > 0)
                .slice(-10)
                .map(m => ({ role: m.role, content: m.content })),
          conversationId,
          personality,
          variant: model.variant,
          regenerate: regenerate || undefined,
        }),
      });
      if (!response.ok || !response.body) {
        throw new Error("stream failed");
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let streamError: string | null = null;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          const line = frame.trim();
          if (!line.startsWith("data:")) continue;
          try {
            const event = JSON.parse(line.slice(5).trim()) as {
              type: string;
              text?: string;
              mode?: "live" | "demo";
              message?: string;
            };
            if (event.type === "searching") {
              setSearching(true);
            } else if (event.type === "delta" && event.text) {
              setSearching(false);
              received += event.text;
              const snapshot = received;
              setMessages([
                ...baseMessages,
                { role: "assistant", content: snapshot },
              ]);
            } else if (event.type === "done" && event.mode) {
              setMode(event.mode);
            } else if (event.type === "error") {
              streamError = event.message ?? null;
            }
          } catch {
            // Ignore partial frames.
          }
        }
      }
      if (streamError) {
        setMessages(baseMessages);
        setError(streamError);
      } else if (!received) {
        setMessages(baseMessages);
        setError(
          t(
            "No reply came back. Please try again — your message is not lost.",
            "কোনো উত্তর আসেনি। আবার চেষ্টা করো — তোমার বার্তা হারায়নি।"
          )
        );
      } else if (!firstExchangeDone.current) {
        firstExchangeDone.current = true;
        onFirstExchange?.(userText);
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        // Stopped by the user: keep whatever arrived.
        if (!received) setMessages(baseMessages);
      } else {
        setMessages(baseMessages);
        setError(
          t(
            "Could not reach the server. Please try again — your message is not lost.",
            "সার্ভারে পৌঁছানো যায়নি। আবার চেষ্টা করো — তোমার বার্তা হারায়নি।"
          )
        );
      }
    } finally {
      setSearching(false);
      setStreaming(false);
      abortRef.current = null;
      inputRef.current?.focus({ preventScroll: true });
    }
  };

  const send = (rawText: string) => {
    const text = rawText.trim();
    if (!text || streaming) return;
    setInput("");
    const base = [...messages, { role: "user" as const, content: text }];
    void streamReply(text, base, false);
  };

  const lastUserIndex = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "user") return i;
    }
    return -1;
  })();

  const regenerate = () => {
    if (streaming || lastUserIndex < 0) return;
    const userText = messages[lastUserIndex].content;
    const base = messages.slice(0, lastUserIndex + 1);
    void streamReply(userText, base, true);
  };

  const copyMessage = async (content: string, index: number) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedIndex(index);
      window.setTimeout(() => setCopiedIndex(null), 1500);
    } catch {
      // Clipboard unavailable; nothing else to do.
    }
  };

  const isPage = variant === "page";

  return (
    <div
      className={
        isPage
          ? "flex min-h-0 flex-1 flex-col"
          : "w-full rounded-2xl border border-border bg-card text-card-foreground shadow-sm"
      }
    >
      {!isPage && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <ModelSelector
            variants={model.variants}
            selected={model.selected}
            onSelect={model.setVariant}
          />
          {aiMode === "demo" && (
            <Badge variant="secondary">{t("Demo mode", "ডেমো মোড")}</Badge>
          )}
          {aiMode === "live" && <Badge>{t("Live AI", "লাইভ AI")}</Badge>}
        </div>
      )}

      {isPage && (
        <div className="border-b border-border px-4 py-2">
          <div className="mx-auto max-w-3xl">
            <ModelSelector
              variants={model.variants}
              selected={model.selected}
              onSelect={model.setVariant}
            />
          </div>
        </div>
      )}

      <div
        ref={boxRef}
        onScroll={() => {
          const box = boxRef.current;
          if (box) {
            nearBottomRef.current =
              box.scrollHeight - box.scrollTop - box.clientHeight < 80;
          }
        }}
        className={
          isPage
            ? "min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-6"
            : "max-h-96 space-y-3 overflow-y-auto px-4 py-4"
        }
      >
        <div className={isPage ? "mx-auto max-w-3xl space-y-4" : "space-y-3"}>
          {messages.length === 0 && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                {t(
                  "Ask anything — in English or Bangla.",
                  "যেকোনো কিছু জিজ্ঞেস করো — বাংলায় বা ইংরেজিতে।"
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                {suggestions.map(prompt => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => send(prompt)}
                    className="min-h-11 rounded-full border border-border bg-background px-3.5 py-2 text-left text-[13px] leading-snug text-foreground transition-colors hover:bg-accent"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((message, index) => (
            <div key={index} className="space-y-1">
              <div
                className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed sm:max-w-[80%] ${
                    message.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground"
                  }`}
                >
                  {message.role === "assistant" ? (
                    message.content ? (
                      <Streamdown>{message.content}</Streamdown>
                    ) : (
                      <span className="flex items-center gap-2 text-muted-foreground">
                        {searching ? (
                          <Globe className="h-4 w-4 animate-pulse" />
                        ) : (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        )}
                        {searching
                          ? t("Searching the web…", "ওয়েবে খুঁজছি…")
                          : t("Thinking…", "ভাবছি…")}
                      </span>
                    )
                  ) : (
                    <span className="whitespace-pre-wrap">{message.content}</span>
                  )}
                </div>
              </div>
              {message.role === "assistant" &&
                message.content &&
                !(streaming && index === messages.length - 1) && (
                  <div className="flex gap-1 pl-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="min-h-11 px-2.5 text-muted-foreground"
                      onClick={() => void copyMessage(message.content, index)}
                      aria-label={t("Copy reply", "উত্তর কপি করো")}
                    >
                      {copiedIndex === index ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                      <span className="ml-1 text-xs">
                        {copiedIndex === index
                          ? t("Copied", "কপি হয়েছে")
                          : t("Copy", "কপি")}
                      </span>
                    </Button>
                    {index === messages.length - 1 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="min-h-11 px-2.5 text-muted-foreground"
                        onClick={regenerate}
                        aria-label={t("Regenerate reply", "আবার উত্তর নাও")}
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span className="ml-1 text-xs">
                          {t("Regenerate", "আবার উত্তর")}
                        </span>
                      </Button>
                    )}
                  </div>
                )}
            </div>
          ))}

          {error && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5">
              <p className="text-sm text-destructive">{error}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-h-11"
                onClick={regenerate}
              >
                <RotateCcw className="mr-1.5 h-4 w-4" />
                {t("Retry", "আবার চেষ্টা")}
              </Button>
            </div>
          )}
        </div>
      </div>

      <form
        onSubmit={e => {
          e.preventDefault();
          send(input);
        }}
        className={
          isPage
            ? "border-t border-border px-4 py-3"
            : "border-t border-border p-3"
        }
      >
        <div className={isPage ? "mx-auto max-w-3xl" : ""}>
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              rows={1}
              placeholder={t("Ask FIDARAR AI…", "FIDARAR AI-কে জিজ্ঞেস করো…")}
              aria-label={t("Your message", "তোমার বার্তা")}
              className="max-h-36 min-h-11 flex-1 resize-none rounded-xl border border-input bg-background px-3.5 py-2.5 text-base text-foreground outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring sm:text-sm"
            />
            {streaming ? (
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="min-h-11 min-w-11 shrink-0"
                onClick={() => abortRef.current?.abort()}
                aria-label={t("Stop generating", "উত্তর থামাও")}
              >
                <Square className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                type="submit"
                size="icon"
                className="min-h-11 min-w-11 shrink-0"
                disabled={!input.trim()}
                aria-label={t("Send", "পাঠাও")}
              >
                <Send className="h-5 w-5" />
              </Button>
            )}
          </div>
          <p className="mt-2 text-center text-[11px] leading-snug text-muted-foreground">
            {t(
              "FIDARAR AI can make mistakes. Check important information.",
              "FIDARAR AI ভুল করতে পারে। গুরুত্বপূর্ণ তথ্য যাচাই করে নাও।"
            )}
          </p>
        </div>
      </form>
    </div>
  );
}
