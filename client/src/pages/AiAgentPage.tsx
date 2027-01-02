import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { FidararDialog } from "@/components/FidararDialog";
import { Bot, CheckCircle2, Loader2, Play, Square } from "lucide-react";

type StepState = {
  title: string;
  status: "waiting" | "running" | "done" | "error" | "stopped";
  result: string | null;
};

/**
 * AI Agent (restored feature): give it a task, it makes a plan and
 * works through each step, showing the real result of every step.
 * Honest scope: it thinks and writes — no web browsing, no code
 * execution, no fake tool calls. Stop works between steps.
 */
export default function AiAgentPage() {
  const { t, lang } = useLanguage();
  const [task, setTask] = useState("");
  const [steps, setSteps] = useState<StepState[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const stopRef = useRef(false);
  const status = trpc.aiAgent.status.useQuery();
  const planMutation = trpc.aiAgent.plan.useMutation();
  const stepMutation = trpc.aiAgent.runStep.useMutation();

  const run = async () => {
    if (task.trim().length < 3 || running) return;
    stopRef.current = false;
    setRunning(true);
    setMessage(null);
    setSteps([]);
    try {
      const plan = await planMutation.mutateAsync({
        task: task.trim(),
        language: lang,
      });
      if (plan.mode !== "live" || plan.steps.length === 0) {
        setMessage(plan.message);
        return;
      }
      const work: StepState[] = plan.steps.map(title => ({
        title,
        status: "waiting",
        result: null,
      }));
      setSteps([...work]);
      const results: string[] = [];
      for (let i = 0; i < work.length; i++) {
        if (stopRef.current) {
          work[i].status = "stopped";
          setSteps([...work]);
          setMessage(t("Stopped. Finished steps are kept above.", "থামানো হয়েছে। শেষ হওয়া ধাপগুলো উপরে আছে।"));
          return;
        }
        work[i].status = "running";
        setSteps([...work]);
        let step = await stepMutation.mutateAsync({
          task: task.trim(),
          step: work[i].title,
          stepIndex: i,
          totalSteps: work.length,
          previousResults: results,
          language: lang,
        });
        if (!(step.mode === "live" && step.result) && !stopRef.current) {
          // One automatic retry — provider hiccups should not kill the run.
          await new Promise(resolve => setTimeout(resolve, 6000));
          step = await stepMutation.mutateAsync({
            task: task.trim(),
            step: work[i].title,
            stepIndex: i,
            totalSteps: work.length,
            previousResults: results,
            language: lang,
          });
        }
        if (step.mode === "live" && step.result) {
          work[i].status = "done";
          work[i].result = step.result
            .replace(/^#{1,6}\s*/gm, "")
            .replace(/\*\*/g, "")
            .replace(/(^|\s)\*([^\*\n]+)\*/g, "$1$2");
          results.push(step.result);
        } else {
          // Mark this step failed but keep going with the remaining steps.
          work[i].status = "error";
          work[i].result = step.message;
        }
        setSteps([...work]);
        if (i < work.length - 1 && !stopRef.current) {
          await new Promise(resolve => setTimeout(resolve, 3000));
        }
      }
      setMessage(
        work.some(step => step.status === "error")
          ? t(
              "Finished, but some steps could not be completed. You can run it again.",
              "শেষ হয়েছে, তবে কিছু ধাপ সম্পূর্ণ হয়নি। আবার চালাতে পারো।"
            )
          : t("All steps finished.", "সব ধাপ শেষ হয়েছে।")
      );
    } catch {
      setMessage(t("Something went wrong. Please try again.", "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করো।"));
    } finally {
      setRunning(false);
    }
  };

  const statusLabel = (step: StepState) => {
    switch (step.status) {
      case "running":
        return t("Working…", "কাজ চলছে…");
      case "done":
        return t("Done", "শেষ");
      case "error":
        return t("Failed", "ব্যর্থ");
      case "stopped":
        return t("Stopped", "থামানো");
      default:
        return t("Waiting", "অপেক্ষায়");
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8">
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
          <Bot className="h-7 w-7 shrink-0 text-primary" />
          {t("AI Agent", "AI এজেন্ট")}
        </h1>
        <p className="text-muted-foreground">
          {t(
            "Give the agent a task. It makes a plan, then completes each step and shows you the result.",
            "এজেন্টকে একটা কাজ দাও। সে পরিকল্পনা করে প্রতিটা ধাপ শেষ করে ফল দেখাবে।"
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
            triggerLabel={t("What can it do?", "এটা কী করতে পারে?")}
            title={t("Honest scope", "সৎ সীমা")}
          >
            <p>
              {t(
                "The agent thinks and writes: planning, drafting, analysing, and organising. It does not browse the web, run code, or use outside tools — and it will never pretend to.",
                "এজেন্ট ভাবে আর লেখে: পরিকল্পনা, খসড়া, বিশ্লেষণ আর সাজানো। এটা ওয়েব ব্রাউজ করে না, কোড চালায় না, বাইরের টুল ব্যবহার করে না — আর কখনো করার ভানও করবে না।"
              )}
            </p>
          </FidararDialog>
        </div>
      </header>

      <Card className="space-y-3 p-4">
        <Textarea
          value={task}
          onChange={event => setTask(event.target.value)}
          maxLength={2000}
          rows={3}
          placeholder={t(
            "Your task… for example: plan a 7-day study routine for my HSC exam and write day 1 in detail",
            "তোমার কাজ… যেমন: আমার HSC পরীক্ষার জন্য ৭ দিনের পড়ার রুটিন বানাও আর প্রথম দিনটা বিস্তারিত লেখো"
          )}
          className="min-h-24"
        />
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={run}
            disabled={task.trim().length < 3 || running}
            className="min-h-11"
          >
            {running ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Play className="mr-2 h-4 w-4" />
            )}
            {running ? t("Agent is working…", "এজেন্ট কাজ করছে…") : t("Start agent", "এজেন্ট শুরু করো")}
          </Button>
          {running ? (
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => {
                stopRef.current = true;
              }}
            >
              <Square className="mr-2 h-4 w-4" />
              {t("Stop", "থামাও")}
            </Button>
          ) : null}
        </div>
        {message ? (
          <p className="rounded-md bg-muted p-3 text-sm" role="status">
            {message}
          </p>
        ) : null}
      </Card>

      {steps.length > 0 ? (
        <ol className="space-y-3">
          {steps.map((step, index) => (
            <li key={index}>
              <Card className="min-w-0 space-y-2 p-4">
                <div className="flex items-start gap-2">
                  {step.status === "running" ? (
                    <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-primary" />
                  ) : step.status === "done" ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  ) : (
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border text-xs">
                      {index + 1}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium break-words">{step.title}</p>
                    <p className="text-xs text-muted-foreground">{statusLabel(step)}</p>
                  </div>
                </div>
                {step.result ? (
                  <div className="whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-sm leading-relaxed">
                    {step.result}
                  </div>
                ) : null}
              </Card>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
