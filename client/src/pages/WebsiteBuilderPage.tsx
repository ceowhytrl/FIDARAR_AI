import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { FidararDialog } from "@/components/FidararDialog";
import { Check, Copy, Download, Globe, Loader2, Sparkles } from "lucide-react";

/**
 * Website Builder (restored feature): describe a site, FIDARAR AI
 * generates one self-contained HTML file. Preview runs in a sandboxed
 * iframe — generated scripts cannot reach this page. Code can be
 * copied or downloaded as a .html file.
 */
export default function WebsiteBuilderPage() {
  const { t, lang } = useLanguage();
  const [prompt, setPrompt] = useState("");
  const [html, setHtml] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [copied, setCopied] = useState(false);
  const status = trpc.websiteBuilder.status.useQuery();
  const generate = trpc.websiteBuilder.generate.useMutation();

  const examples = [
    t("A tea stall in Dhaka with menu and prices", "ঢাকার একটা চায়ের দোকান, মেনু আর দামসহ"),
    t("A portfolio page for a web designer", "একজন ওয়েব ডিজাইনারের পোর্টফোলিও পেজ"),
    t("A coaching center admission page", "একটা কোচিং সেন্টারের ভর্তির পেজ"),
  ];

  const run = async () => {
    if (prompt.trim().length < 3 || generate.isPending) return;
    setMessage(null);
    try {
      const result = await generate.mutateAsync({
        prompt: prompt.trim(),
        language: lang,
      });
      if (result.mode === "live" && result.html) {
        setHtml(result.html);
        setTab("preview");
      } else {
        setMessage(result.message);
      }
    } catch {
      setMessage(
        t(
          "Something went wrong. Please try again.",
          "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করো।"
        )
      );
    }
  };

  const copyCode = async () => {
    if (!html) return;
    try {
      await navigator.clipboard.writeText(html);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const download = () => {
    if (!html) return;
    const url = URL.createObjectURL(
      new Blob([html], { type: "text/html;charset=utf-8" })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "fidarar-website.html";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8">
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
          <Globe className="h-7 w-7 shrink-0 text-primary" />
          {t("Website Builder", "ওয়েবসাইট বিল্ডার")}
        </h1>
        <p className="text-muted-foreground">
          {t(
            "Describe your website and FIDARAR AI will build it as one HTML file you can preview, copy, and download.",
            "তোমার ওয়েবসাইটের বর্ণনা দাও — FIDARAR AI একটা HTML ফাইল হিসেবে তৈরি করে দেবে, যা দেখতে, কপি করতে আর ডাউনলোড করতে পারবে।"
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {status.data ? (
            <Badge variant={status.data.configured ? "default" : "secondary"}>
              {status.data.configured
                ? t("Live AI", "লাইভ AI")
                : t("Not switched on yet", "এখনো চালু হয়নি")}
            </Badge>
          ) : null}
          <FidararDialog
            triggerLabel={t("Is the preview safe?", "প্রিভিউ কি নিরাপদ?")}
            title={t("Safe preview", "নিরাপদ প্রিভিউ")}
          >
            <p>
              {t(
                "The generated website runs inside a sandboxed frame. Its code cannot read this page, your account, or your browser data. Downloading gives you a single .html file that works on its own.",
                "তৈরি ওয়েবসাইটটা একটা স্যান্ডবক্স ফ্রেমের ভেতরে চলে। এর কোড এই পেজ, তোমার অ্যাকাউন্ট বা ব্রাউজারের তথ্য পড়তে পারে না। ডাউনলোড করলে একটা .html ফাইল পাবে, যা নিজে নিজেই চলে।"
              )}
            </p>
          </FidararDialog>
        </div>
      </header>

      <Card className="space-y-3 p-4">
        <Textarea
          value={prompt}
          onChange={event => setPrompt(event.target.value)}
          maxLength={2000}
          rows={3}
          placeholder={t(
            "Describe your website… for example: a bakery in Chattogram with cakes, prices, and an order section",
            "তোমার ওয়েবসাইটের বর্ণনা দাও… যেমন: চট্টগ্রামের একটা বেকারি, কেক, দাম আর অর্ডারের অংশসহ"
          )}
          className="min-h-24"
        />
        <div className="flex flex-wrap gap-2">
          {examples.map(example => (
            <Button
              key={example}
              variant="outline"
              size="sm"
              className="min-h-11"
              onClick={() => setPrompt(example)}
            >
              {example}
            </Button>
          ))}
        </div>
        <Button
          onClick={run}
          disabled={prompt.trim().length < 3 || generate.isPending}
          className="min-h-11 w-full sm:w-auto"
        >
          {generate.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="mr-2 h-4 w-4" />
          )}
          {generate.isPending
            ? t("Building your website…", "ওয়েবসাইট তৈরি হচ্ছে…")
            : t("Build website", "ওয়েবসাইট বানাও")}
        </Button>
        {message ? (
          <p className="rounded-md bg-muted p-3 text-sm" role="status">
            {message}
          </p>
        ) : null}
      </Card>

      {html ? (
        <Card className="min-w-0 space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex overflow-hidden rounded-md border border-border">
              <Button
                variant={tab === "preview" ? "default" : "ghost"}
                size="sm"
                className="min-h-11 rounded-none"
                onClick={() => setTab("preview")}
              >
                {t("Preview", "প্রিভিউ")}
              </Button>
              <Button
                variant={tab === "code" ? "default" : "ghost"}
                size="sm"
                className="min-h-11 rounded-none"
                onClick={() => setTab("code")}
              >
                {t("Code", "কোড")}
              </Button>
            </div>
            <div className="ml-auto flex gap-2">
              <Button variant="outline" size="sm" className="min-h-11" onClick={copyCode}>
                {copied ? <Check className="mr-1 h-4 w-4" /> : <Copy className="mr-1 h-4 w-4" />}
                {copied ? t("Copied", "কপি হয়েছে") : t("Copy", "কপি")}
              </Button>
              <Button size="sm" className="min-h-11" onClick={download}>
                <Download className="mr-1 h-4 w-4" />
                {t("Download .html", ".html ডাউনলোড")}
              </Button>
            </div>
          </div>
          {tab === "preview" ? (
            <iframe
              title={t("Generated website preview", "তৈরি ওয়েবসাইটের প্রিভিউ")}
              srcDoc={html}
              sandbox="allow-scripts"
              className="h-[70vh] w-full rounded-md border border-border bg-white"
            />
          ) : (
            <pre className="max-h-[70vh] overflow-auto rounded-md bg-muted p-3 text-xs leading-relaxed">
              {html}
            </pre>
          )}
        </Card>
      ) : null}
    </div>
  );
}
