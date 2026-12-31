"use client";
import { useState } from "react";
export default function Advice({ plan }: { plan: () => Promise<string[] | null> }) {
  const [busy, setBusy] = useState(false),
    [tips, set] = useState<string[]>([]),
    [err, say] = useState("");
  return (
    <div className="mt-3 text-sm">
      {!tips.length && (
        <>
          <p>AI uses the action, role, skill and weekly hours only. Up to 10 requests daily.</p>
          <button
            className="mt-2 text-teal-900 underline"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              say("");
              try {
                const steps = await plan();
                if (steps) set(steps);
                else say("Check consent or the daily limit.");
              } catch {
                say("Please try again later.");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Preparing…" : "Get a 15-minute AI plan"}
          </button>
        </>
      )}
      {err && <p role="alert">{err}</p>}
      <ol className="list-decimal pl-5">
        {tips.map((tip, i) => (
          <li key={i}>{tip}</li>
        ))}
      </ol>
    </div>
  );
}
