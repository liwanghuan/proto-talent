"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface CoachApiResponse {
  remaining?: unknown;
  error?: unknown;
  reply?: unknown;
  suggested_questions?: unknown;
}

interface JobCoachProps {
  diagnosisId: string;
  initialRemaining: number;
}

const STARTER_QUESTIONS = [
  "Which skill gap should I work on first?",
  "Help me turn a project into an interview story.",
  "Suggest one focused task for this week.",
];

export function JobCoach({ diagnosisId, initialRemaining }: JobCoachProps) {
  const [remaining, setRemaining] = useState(initialRemaining);
  const chatLog = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [suggestions, setSuggestions] = useState(STARTER_QUESTIONS);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const log = chatLog.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, busy]);

  async function send(question: string) {
    const content = question.trim();
    if (!content || busy) return;

    const history = messages.slice(-10);
    const userMessage: Message = { role: "user", content };
    setDraft(question);
    setError("");
    setBusy(true);

    try {
      const response = await fetch(`/api/diagnosis/${diagnosisId}/coach`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: content, history }),
      });
      const data = (await response.json().catch(() => null)) as CoachApiResponse | null;

      if (typeof data?.remaining === "number") setRemaining(data.remaining);
      if (!response.ok) {
        const message = typeof data?.error === "string" ? data.error : "The coach could not respond. Try again.";
        throw new Error(message);
      }
      if (!data || typeof data.reply !== "string") {
        throw new Error("The coach returned an invalid response. Try again.");
      }

      const reply: Message = { role: "assistant", content: data.reply };
      setMessages((current) => [...current, userMessage, reply]);
      setDraft("");
      const nextQuestions = Array.isArray(data.suggested_questions)
        ? data.suggested_questions.filter((item): item is string => typeof item === "string").slice(0, 3)
        : [];
      setSuggestions(nextQuestions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The coach could not respond. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(draft);
  }

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Job-search coach</h2>
        <p className="mt-1 text-sm text-slate-600">
          We send your question and up to 10 recent messages to our AI service with your resume, job description,
          diagnosis, learning plan and latest completed interview feedback. Please leave out contact details. This chat clears when you reload the page.
        </p>
      </div>

      <div ref={chatLog} aria-live="polite" className="max-h-96 space-y-3 overflow-y-auto rounded-lg bg-slate-50 p-3">
        {messages.length === 0 && (
          <p className="text-sm text-slate-500">
            Your coach uses this diagnosis and target role to tailor its guidance.
          </p>
        )}
        {messages.map((message, index) => {
          const isUser = message.role === "user";
          const alignment = isUser ? "justify-end" : "justify-start";
          const bubble = isUser
            ? "bg-brand text-white"
            : "border border-slate-200 bg-white text-slate-800";
          return (
            <div key={`${message.role}-${index}`} className={`flex ${alignment}`}>
              <p className={`max-w-[90%] whitespace-pre-wrap rounded-xl px-3 py-2 text-sm ${bubble}`}>
                {message.content}
              </p>
            </div>
          );
        })}
        {busy && <p className="text-sm text-slate-500">Thinking…</p>}
      </div>

      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {suggestions.map((question) => (
            <button
              key={question}
              type="button"
              disabled={busy || !!draft.trim()}
              onClick={() => void send(question)}
              className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {question}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={submit} className="space-y-2">
        <label htmlFor="job-coach-question" className="sr-only">
          Your question
        </label>
        <textarea
          id="job-coach-question"
          readOnly={busy}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={2000}
          rows={3}
          placeholder="What would you like help with?"
          className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500">Up to 2,000 characters · {remaining} requests left · Resets at midnight (UTC+8)</p>
          <Button type="submit" disabled={busy || !draft.trim()}>
            {busy ? "Thinking…" : "Ask coach"}
          </Button>
        </div>
      </form>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </section>
  );
}

