"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { redactContacts } from "@/lib/privacy/redact";
import { Button } from "@/components/ui";

interface Turn {
  index: number;
  questionType: string;
  exchanges: { role: "interviewer" | "student"; text: string }[];
  scored: boolean;
}

const TYPE_LABEL: Record<string, string> = { behavioural: "Behavioural", technical: "Technical", resume: "Resume deep-dive" };

export function InterviewChat({ sessionId, turns }: { sessionId: string; turns: Turn[] }) {
  const router = useRouter();
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  const current = turns.find((t) => !t.scored);
  const visible = turns.filter((t) => t.scored || t === current);
  const cleanAnswer = redactContacts(answer.trim());
  const words = cleanAnswer.split(/\s+/).filter(Boolean).length;

  // Keep the braces: newer Chrome returns a Promise from scrollIntoView, and React would call it as the cleanup function.
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!cleanAnswer || loading) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/interview/${sessionId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer: cleanAnswer }),
      });
      if (!res.ok) return setError((await res.json().catch(() => ({}))).error ?? "Something went wrong.");
      setAnswer("");
      router.refresh();
    } catch {
      setError("Connection lost. Your draft is still here. Check your interview progress before retrying.");
    } finally {
      setLoading(false);
    }
  }

  async function abandon() {
    if (!confirm("End this interview without finishing? You can start a new one later.")) return;
    await fetch(`/api/interview/${sessionId}/abandon`, { method: "POST" });
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>Question {Math.min((current?.index ?? 5) + 1, 6)} of 6</span>
        <span>Progress saves automatically. You can leave and come back.</span>
      </div>
      <div className="space-y-4">
        {visible.map((t) => (
          <div key={t.index} className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Q{t.index + 1} · {TYPE_LABEL[t.questionType]}</p>
            {t.exchanges.map((x, i) => (
              <div key={i} className={x.role === "interviewer" ? "mr-8 rounded-2xl rounded-tl-sm bg-white p-3 text-sm shadow-sm ring-1 ring-slate-200" : "ml-8 whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-brand p-3 text-sm text-white"}>
                {i > 0 && x.role === "interviewer" && <span className="mb-1 block text-xs font-medium text-amber-700">Follow-up</span>}
                {x.text}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div ref={bottom} />
      {current && (
        <form onSubmit={send} className="sticky bottom-0 space-y-2 border-t border-slate-200 bg-slate-50 pb-2 pt-3">
          <p id="interview-privacy" className="text-xs text-slate-600">
            Your answer is saved and sent to AI for feedback. Leave out personal details.
          </p>
          {cleanAnswer !== answer.trim() && (
            <details className="rounded-lg bg-teal-50 p-2 text-sm text-teal-900">
              <summary className="cursor-pointer">Contact details detected · Preview what will be sent</summary>
              <p className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap break-words">{cleanAnswer}</p>
            </details>
          )}
          <textarea aria-describedby="interview-privacy" readOnly={loading} maxLength={5000} value={answer} onChange={(e) => setAnswer(e.target.value)} rows={5} placeholder="Type your answer. Aim for at least 30 words and use concrete examples." className="w-full rounded-lg border border-slate-300 p-3 text-sm" data-testid="answer-box" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`text-xs ${words >= 30 ? "text-emerald-700" : "text-slate-500"}`}>{words} words</span>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={abandon}>End early</Button>
              <Button type="submit" disabled={loading || !answer.trim()}>{loading ? "Interviewer is thinking…" : "Send answer"}</Button>
            </div>
          </div>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        </form>
      )}
    </div>
  );
}
