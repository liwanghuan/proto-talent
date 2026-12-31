"use client";
import { useState } from "react";
import { formats } from "@/lib/llm/schemas/material";
import { write } from "./action";
export default function Writer({ id }: { id: string }) {
  const [draft, set] = useState(""),
    [sources, setSources] = useState<string[]>([]),
    [busy, wait] = useState(false),
    [msg, say] = useState("");
  return (
    <div className="space-y-4 rounded-xl bg-white p-5">
      <p>
        Generating sends your filtered resume and job description to AI. Review every claim and replace
        placeholders. Drafts stay on this page. Nothing is sent to recruiters.
      </p>
      <form
        className="flex flex-wrap gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (draft && !confirm("Replace the current draft?")) return;
          const fields = Object.fromEntries(new FormData(e.currentTarget));
          wait(true);
          say("");
          try {
            const r = await write({ id, ...fields });
            if (!r) return say("Check consent or the daily limit of 10 drafts.");
            set(r.draft);
            setSources(r.evidence);
          } catch {
            say("Draft unavailable. Please retry.");
          } finally {
            wait(false);
          }
        }}
      >
        <select disabled={busy} aria-label="Document" name="format" className="rounded border p-2">
          {formats.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <select disabled={busy} aria-label="Language" name="language" className="rounded border p-2">
          <option>English</option>
          <option>中文</option>
        </select>
        <button disabled={busy} className="rounded bg-brand px-4 py-2 text-white">
          {busy ? "Writing…" : "Generate draft"}
        </button>
      </form>
      {msg && <p role="status">{msg}</p>}
      <textarea
        readOnly={busy}
        value={draft}
        aria-label="Editable draft"
        onChange={(e) => set(e.target.value)}
        placeholder="Review and edit your draft here"
        className="w-full rounded border p-3"
        rows={12}
      />
      {draft && (
        <>
          <a
            className="text-brand underline"
            download="application.txt"
            href={"data:text/plain;charset=utf-8," + encodeURIComponent(draft)}
          >
            Download TXT
          </a>
          <button
            className="ml-4 text-brand"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(draft);
                say("Copied");
              } catch {
                say("Select the draft and copy manually.");
              }
            }}
          >
            Copy
          </button>
          <h2 className="font-semibold">Supporting excerpts from your resume</h2>
          {sources.length ? (
            sources.map((s, i) => (
              <blockquote className="border-l-2 pl-3" key={i}>
                {s}
              </blockquote>
            ))
          ) : (
            <p>No exact quotes returned. Check the draft manually.</p>
          )}
        </>
      )}
    </div>
  );
}
