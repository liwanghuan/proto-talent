"use client";
import { useState } from "react";
import { grade } from "./action";
import { weakest, dimensions, drills } from "@/lib/interview/review";
import type { TurnScore } from "@/lib/llm/schemas/interview";
type Row = { id: string; question: string; answer: string; scores: TurnScore; kind: string; day: string };
function Retry({ row }: { row: Row }) {
  const [draft, setDraft] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [after, setAfter] = useState<TurnScore | null>(null);
  const weak = weakest(row.scores);
  async function retry() {
    setBusy(true);
    setError("");
    try {
      const score = await grade(row.id, draft);
      if (score) setAfter(score);
      else setError("Check consent and your daily limit of 10 practice attempts.");
    } catch {
      setError("Scoring failed. Your draft is still available.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="rounded-xl border bg-white p-4">
      <summary className="cursor-pointer font-semibold">
        <span className="block text-xs text-teal-700">
          {row.day} · {row.kind} · {weak} {row.scores[weak].score}/5
        </span>
        {row.question}
      </summary>
      <p className="my-3 whitespace-pre-wrap break-words text-sm">{row.answer}</p>
      <p className="rounded bg-teal-50 p-3">{drills[weak]}</p>
      {dimensions.map((k) => (
        <div className="my-2 border-b pb-2 text-sm" key={k}>
          <b className="capitalize">
            {k} · {row.scores[k].score}/5 {after && "→ " + after[k].score + "/5"}
          </b>
          <p>{row.scores[k].justification}</p>
          {after && <p className="text-teal-800">Retry · {after[k].justification}</p>}
        </div>
      ))}
      <textarea
        aria-label="Practice answer"
        maxLength={5000}
        readOnly={busy}
        className="w-full rounded border p-3"
        rows={5}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setAfter(null);
        }}
      />
      <button
        className="rounded bg-brand p-2 text-white disabled:opacity-50"
        onClick={retry}
        disabled={busy || !draft.trim()}
      >
        {busy ? "Scoring…" : "Score retry"}
      </button>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
export default function Review({ rows }: { rows: Row[] }) {
  const [filter, set] = useState("all");
  const list = rows.filter((r) => filter === "all" || r.scores[filter as keyof TurnScore].score <= 3);
  return (
    <div className="space-y-4">
      <p>
        Lowest scores first. Choose a dimension to practise scores of 3 or below. AI grades retries separately.
        Original results stay unchanged. Leave out contact details.
      </p>
      <select
        className="rounded border p-2"
        value={filter}
        aria-label="Practice focus"
        onChange={(e) => set(e.target.value)}
      >
        <option value="all">All questions</option>
        {dimensions.map((d) => (
          <option key={d}>{d}</option>
        ))}
      </select>
      {list.map((r) => (
        <Retry key={r.id} row={r} />
      ))}
      {!list.length && <p>No questions for this focus yet.</p>}
    </div>
  );
}
