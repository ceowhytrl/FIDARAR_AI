import React, { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Check,
  Copy,
  Globe,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Type,
  Volume2,
} from "lucide-react";
import { Streamdown } from "streamdown";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { ModelSelector, useModelVariant } from "@/components/ModelSelector";
import {
  SourceCards,
  parseMessageSources,
  type SourceItem,
} from "@/components/SourceCards";

export interface StreamingChatMessage {
  role: "user" | "assistant";
  content: string;
  /** Source cards for this answer (from the stream sources event). */
  sources?: SourceItem[];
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
  /** Big greeting shown in the empty state (app shell new chat). */
  greeting?: string;
  /**
   * Intercept the first send (new-chat screen): return true when the
   * caller handled it (e.g. created a conversation and navigated).
   */
  onSendIntercept?: (text: string) => Promise<boolean>;
  /** Send this text once on mount (pending first message). */
  autoSendText?: string;
}

// --- Web Speech API (free, built into Chrome/Edge/Safari) ---
interface SpeechRecognitionResultItem {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultItem>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (
    (w.SpeechRecognition as SpeechRecognitionCtor) ||
    (w.webkitSpeechRecognition as SpeechRecognitionCtor) ||
    null
  );
}

/** Plain text for text-to-speech: no markdown, links, sources, emoji. */
export function cleanTextForSpeech(content: string): string {
  let text = content;
  // Drop the server sources block and everything after it.
  text = text.split(/\n\s*(সূত্র|Sources)\s*:/)[0];
  text = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[#>*_`~|]/g, " ")
    .replace(/^\s*[-•]\s*/gm, "")
    .replace(
      /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();
  return text;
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
  greeting,
  onSendIntercept,
  autoSendText,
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
  // Readable text sizes: "normal" is already large (17px mobile /
  // 18px desktop); "large" goes further for low-vision readers.
  const [textSize, setTextSize] = useState<"normal" | "large">(() => {
    try {
      return window.localStorage.getItem("fidarar-chat-text-size") ===
        "large"
        ? "large"
        : "normal";
    } catch {
      return "normal";
    }
  });
  const toggleTextSize = () => {
    setTextSize(prev => {
      const next = prev === "large" ? "normal" : "large";
      try {
        window.localStorage.setItem("fidarar-chat-text-size", next);
      } catch {
        // Storage unavailable; choice still applies for this session.
      }
      return next;
    });
  };
  const messageTextClass =
    textSize === "large"
      ? "text-[19px] leading-[1.75] sm:text-[20px]"
      : "text-[17px] leading-[1.7] sm:text-[18px]";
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
              items?: SourceItem[];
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
            } else if (
              event.type === "sources" &&
              Array.isArray(event.items) &&
              event.items.length > 0
            ) {
              const items = event.items;
              setMessages([
                ...baseMessages,
                { role: "assistant", content: received, sources: items },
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
    if (onSendIntercept && messages.length === 0) {
      void onSendIntercept(text).then(handled => {
        if (!handled) sendNow(text);
      });
      return;
    }
    sendNow(text);
  };

  const sendNow = (text: string) => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeakingIndex(null);
    if (listening) stopListening();
    setInput("");
    const base = [...messages, { role: "user" as const, content: text }];
    void streamReply(text, base, false);
  };

  const autoSentRef = useRef(false);
  useEffect(() => {
    if (autoSendText && !autoSentRef.current) {
      autoSentRef.current = true;
      sendNow(autoSendText);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSendText]);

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

  const copyMessage = async (message: StreamingChatMessage, index: number) => {
    try {
      const parsed = parseMessageSources(message.content);
      const sources = message.sources ?? parsed.sources;
      const text =
        sources.length > 0 && !/\n\s*(সূত্র|Sources?)\s*:/i.test(message.content)
          ? `${parsed.text}\n\n${lang === "bn" ? "সূত্র:" : "Sources:"}\n${sources
              .map(item => `- ${item.title}: ${item.url}`)
              .join("\n")}`
          : message.content.replace(
              /<!--fidarar-sources:[A-Za-z0-9+/=]+-->/g,
              ""
            );
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      window.setTimeout(() => setCopiedIndex(null), 1500);
    } catch {
      // Clipboard unavailable; nothing else to do.
    }
  };

  // --- Voice input (mic) ---
  const [micSupported] = useState(() => getSpeechRecognitionCtor() !== null);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const dictationBaseRef = useRef("");

  const stopListening = () => {
    recognitionRef.current?.stop();
  };

  const startListening = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || listening) return;
    setVoiceError(null);
    const recognition = new Ctor();
    recognition.lang = lang === "bn" ? "bn-BD" : "en-US";
    recognition.interimResults = true;
    recognition.continuous = true;
    dictationBaseRef.current = input ? `${input.trimEnd()} ` : "";
    recognition.onresult = e => {
      let transcript = "";
      for (let i = 0; i < e.results.length; i++) {
        transcript += e.results[i][0].transcript;
      }
      setInput(dictationBaseRef.current + transcript);
    };
    recognition.onerror = e => {
      setListening(false);
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setVoiceError(
          t(
            "Microphone permission was denied. Allow the microphone in your browser settings to use voice input.",
            "মাইক্রোফোনের অনুমতি দেওয়া হয়নি। ভয়েসে লিখতে ব্রাউজারের সেটিংসে মাইক্রোফোনের অনুমতি দাও।"
          )
        );
      } else if (e.error === "no-speech") {
        setVoiceError(
          t(
            "Nothing was heard. Tap the mic and speak again.",
            "কিছু শোনা যায়নি। মাইকে চাপ দিয়ে আবার বলো।"
          )
        );
      } else if (e.error !== "aborted") {
        setVoiceError(
          t(
            "Voice input could not start. Please type instead.",
            "ভয়েস চালু করা যায়নি। লিখে পাঠাও।"
          )
        );
      }
    };
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      inputRef.current?.focus({ preventScroll: true });
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  // --- Voice output (listen to a reply) ---
  const [ttsSupported] = useState(
    () => typeof window !== "undefined" && "speechSynthesis" in window
  );
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);

  const stopSpeaking = () => {
    window.speechSynthesis?.cancel();
    setSpeakingIndex(null);
  };

  const speakMessage = (content: string, index: number) => {
    if (!ttsSupported) return;
    if (speakingIndex === index) {
      stopSpeaking();
      return;
    }
    window.speechSynthesis.cancel();
    const text = cleanTextForSpeech(content);
    if (!text) return;
    const isBangla = /[\u0980-\u09FF]/.test(text);
    const voices = window.speechSynthesis.getVoices();
    const voice =
      voices.find(v =>
        v.lang.toLowerCase().startsWith(isBangla ? "bn" : "en")
      ) ?? null;
    // Split into sentence-sized chunks; long single utterances stall
    // in some browsers.
    const chunks =
      text.match(/[^।.!?\n]+[।.!?]?/g)?.map(c => c.trim()).filter(Boolean) ??
      [text];
    setSpeakingIndex(index);
    chunks.forEach((chunk, i) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = isBangla ? "bn-BD" : "en-US";
      if (voice) utterance.voice = voice;
      utterance.rate = 1;
      if (i === chunks.length - 1) {
        utterance.onend = () => setSpeakingIndex(null);
        utterance.onerror = () => setSpeakingIndex(null);
      }
      window.speechSynthesis.speak(utterance);
    });
  };

  // Stop voice activity when leaving the chat.
  useEffect(() => {
    if (ttsSupported) window.speechSynthesis.getVoices();
    return () => {
      recognitionRef.current?.abort();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isPage = variant === "page";

  const textSizeButton = (
    <button
      type="button"
      onClick={toggleTextSize}
      aria-pressed={textSize === "large"}
      aria-label={t("Change text size", "লেখার আকার বদলাও")}
      className="flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
    >
      <Type className="h-4 w-4 shrink-0 text-muted-foreground" />
      {textSize === "large"
        ? t("Text: Large", "লেখা: বড়")
        : t("Text: Normal", "লেখা: সাধারণ")}
    </button>
  );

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
          {textSizeButton}
        </div>
      )}

      {isPage && (
        <div className="border-b border-border px-4 py-2">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2">
            <ModelSelector
              variants={model.variants}
              selected={model.selected}
              onSelect={model.setVariant}
            />
            {textSizeButton}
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
              {greeting && (
                <h1 className="pb-2 pt-6 text-center text-3xl font-bold tracking-tight sm:text-4xl">
                  {greeting}
                </h1>
              )}
              <p className="text-base text-muted-foreground sm:text-[17px]">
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
                    className="min-h-11 rounded-full border border-border bg-background px-4 py-2.5 text-left text-[15px] leading-snug text-foreground transition-colors hover:bg-accent"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((message, index) => {
            // Stored answers may carry a সূত্র block / structured
            // sources comment — show clean text + source cards.
            const parsed =
              message.role === "assistant"
                ? parseMessageSources(message.content)
                : null;
            const answerText = parsed ? parsed.text : message.content;
            const answerSources =
              message.sources ??
              (parsed && parsed.sources.length > 0 ? parsed.sources : []);
            return (
            <div key={index} className="space-y-1">
              <div
                className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`min-w-0 ${
                    message.role === "user"
                      ? "max-w-[88%] sm:max-w-[80%]"
                      : "w-full max-w-[94%] sm:max-w-[88%]"
                  }`}
                >
                <div
                  className={`rounded-2xl px-4 py-3 ${messageTextClass} ${
                    message.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground"
                  }`}
                >
                  {message.role === "assistant" ? (
                    message.content ? (
                      <div className="chat-markdown">
                        <Streamdown>{answerText}</Streamdown>
                      </div>
                    ) : (
                      <span className="flex items-center gap-2 text-muted-foreground">
                        {searching ? (
                          <Globe className="h-5 w-5 shrink-0 animate-pulse" />
                        ) : (
                          <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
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
                {message.role === "assistant" && answerSources.length > 0 && (
                  <SourceCards items={answerSources} />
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
                      onClick={() => void copyMessage(message, index)}
                      aria-label={t("Copy reply", "উত্তর কপি করো")}
                    >
                      {copiedIndex === index ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                      <span className="ml-1 text-sm">
                        {copiedIndex === index
                          ? t("Copied", "কপি হয়েছে")
                          : t("Copy", "কপি")}
                      </span>
                    </Button>
                    {ttsSupported && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="min-h-11 px-2.5 text-muted-foreground"
                        onClick={() => speakMessage(message.content, index)}
                        aria-label={
                          speakingIndex === index
                            ? t("Stop listening", "শোনা থামাও")
                            : t("Listen to reply", "উত্তর শোনো")
                        }
                        aria-pressed={speakingIndex === index}
                      >
                        {speakingIndex === index ? (
                          <Square className="h-4 w-4" />
                        ) : (
                          <Volume2 className="h-5 w-5" />
                        )}
                        <span className="ml-1 text-sm">
                          {speakingIndex === index
                            ? t("Stop", "থামাও")
                            : t("Listen", "শোনো")}
                        </span>
                      </Button>
                    )}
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
                        <span className="ml-1 text-sm">
                          {t("Regenerate", "আবার উত্তর")}
                        </span>
                      </Button>
                    )}
                  </div>
                )}
            </div>
            );
          })}

          {error && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5">
              <p className="text-base text-destructive">{error}</p>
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
              className="max-h-36 min-h-11 flex-1 resize-none rounded-xl border border-input bg-background px-4 py-3 text-[17px] leading-normal text-foreground outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring"
            />
            {micSupported && !streaming && (
              <Button
                type="button"
                size="icon"
                variant={listening ? "destructive" : "outline"}
                className={`min-h-11 min-w-11 shrink-0 ${listening ? "animate-pulse" : ""}`}
                onClick={listening ? stopListening : startListening}
                aria-label={
                  listening
                    ? t("Stop voice input", "ভয়েস থামাও")
                    : t("Voice input", "ভয়েসে লেখো")
                }
                aria-pressed={listening}
                title={t(
                  "Voice input uses your browser's speech service",
                  "ভয়েসে ব্রাউজারের নিজস্ব সার্ভিস ব্যবহার হয়"
                )}
              >
                {listening ? (
                  <MicOff className="h-5 w-5" />
                ) : (
                  <Mic className="h-5 w-5" />
                )}
              </Button>
            )}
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
          {listening && (
            <p
              className="mt-2 flex items-center justify-center gap-2 text-base font-medium text-destructive"
              aria-live="polite"
            >
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-destructive" />
              {t("Listening… speak now", "শুনছি… এখন বলো")}
            </p>
          )}
          {voiceError && !listening && (
            <p className="mt-2 text-center text-sm text-destructive">
              {voiceError}
            </p>
          )}
          <p className="mt-2 text-center text-[13px] leading-snug text-muted-foreground">
            {t(
              "FIDARAR AI can make mistakes. Check important information.",
              "FIDARAR AI ভুল করতে পারে। গুরুত্বপূর্ণ তথ্য যাচাই করে নাও।"
            )}
            {micSupported &&
              t(
                " Voice uses your browser's speech service.",
                " ভয়েসে ব্রাউজারের নিজস্ব সার্ভিস ব্যবহার হয়।"
              )}
          </p>
        </div>
      </form>
    </div>
  );
}
