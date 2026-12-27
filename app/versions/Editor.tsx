"use client";
import { useState } from "react";
import type { RewriteOutput } from "@/lib/llm/schemas/rewrite";
export function Editor({ text, suggestions }: { text: string; suggestions: RewriteOutput["suggestions"] }) {
  const [draft, setDraft] = useState(text);
  return (
    <div className="space-y-3">
      <h2 className="font-semibold">Prepare a revised copy</h2>
      <p className="text-sm">
        Check facts and restore your contact details before applying. Changes stay in this tab. Upload the revised
        document as PDF or DOCX for a new diagnosis.
      </p>
      {suggestions.map((s, i) => (
        <details key={i} className="rounded border p-3">
          <summary className="cursor-pointer">{s.original}</summary>
          <p className="my-2 text-sm">{s.rewritten}</p>
          <p className="text-xs">{s.reason}</p>
          <button
            className="text-brand underline disabled:opacity-40"
            disabled={!draft.includes(s.original)}
            onClick={() => setDraft(draft.replace(s.original, () => s.rewritten))}
          >
            Apply suggestion
          </button>
        </details>
      ))}
      <textarea
        className="w-full rounded-lg border p-3 text-sm"
        aria-label="Revised resume"
        rows={12}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      <button className="mr-4 text-brand" onClick={() => setDraft(text)}>
        Reset draft
      </button>
      <a
        download="resume.txt"
        href={"data:text/plain;charset=utf-8," + encodeURIComponent(draft)}
        className="rounded-lg bg-brand px-4 py-2 text-white"
      >
        Download TXT
      </a>
    </div>
  );
}
