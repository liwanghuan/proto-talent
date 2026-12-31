"use client";
import { useState } from "react";
import { rankRoles, type profiles } from "@/lib/skills/explore";
import Link from "next/link";
export default function Compare({ rows, hours }: { rows: ReturnType<typeof profiles>; hours: number }) {
  const [interest, setInterest] = useState(""),
    [budget, setBudget] = useState(hours);
  const sorted = rankRoles(rows, interest, budget);
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-bold">Explore three career paths</h1>
      <p>
        One resume, three skill lists. Coverage measures keyword mentions only. It does not predict hiring or
        replace a job-specific diagnosis.
      </p>
      <div className="flex flex-wrap gap-5">
        <label>
          Preferred role
          <select
            className="block rounded border p-2"
            value={interest}
            onChange={(e) => setInterest(e.target.value)}
          >
            <option value="">Open to all</option>
            {rows.map((r) => (
              <option value={r.id} key={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Hours per week · {budget}
          <input
            className="block"
            type="range"
            min="1"
            max="60"
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value))}
          />
        </label>
      </div>
      <div className="rounded-xl bg-teal-50 p-4 text-teal-900" role="status">
        {rows.some((r) => r.coverage)
          ? "Explore first — " + sorted[0].title
          : "Insufficient evidence for a recommendation."}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {sorted.map((r) => (
          <article key={r.id} className="space-y-3 rounded-xl border bg-white p-4">
            <h2 className="font-bold">{r.title}</h2>
            <p className="text-2xl font-semibold text-teal-800">{r.coverage}%</p>
            <progress className="w-full accent-teal-700" aria-label={r.title} max={100} value={r.coverage} />
            <p>
              {r.matched.length} skills mentioned · {r.gaps.length} to check
            </p>
            <p>Trial plan · {r.weeks} weeks</p>
            <details>
              <summary>Evidence</summary>
              {r.matched.map((s) => (
                <p className="mt-2 text-sm" key={s.name}>
                  {s.name} — {s.terms.join(", ")}
                </p>
              ))}
            </details>
            <p className="text-sm">
              {r.gaps.length
                ? "Investigate next — " + r.gaps.join(", ")
                : "Validate proficiency with a specific job description."}
            </p>
          </article>
        ))}
      </div>
      <p className="text-xs">
        Illustrative ranking adds 12 points for your preference and subtracts one per trial week. Each unmentioned
        skill gets three hours of exploration, with weeks rounded up. This is not an estimate of mastery.
      </p>
      <Link className="block text-brand underline" href="/onboard">
        Check a real job description
      </Link>
    </section>
  );
}
