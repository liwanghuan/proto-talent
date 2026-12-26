import { requireAdmin } from "@/lib/auth/session";
import { Card, PageHeader } from "@/components/ui";
import { pilotMetrics } from "@/lib/admin/metrics";
import { providerLabel } from "@/lib/llm/client";

const pct = (x: number | null) => (x === null ? "–" : `${Math.round(x * 100)}%`);
const num = (x: number | null, d = 1) => (x === null ? "–" : x.toFixed(d));
const usd = (x: number | null) => (x === null ? "–" : `$${x.toFixed(4)}`);

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await requireAdmin();
  const m = await pilotMetrics();
  const tiles = [
    { label: "Sign-ups", value: String(m.signups), sub: `${m.consented} consented` },
    { label: "Diagnosis completion", value: pct(m.diagnosisCompletionRate), sub: "of consented students" },
    { label: "Interview completion", value: pct(m.interviewCompletionRate), sub: "of diagnosed students" },
    { label: "Avg readiness", value: num(m.avgReadiness, 0), sub: "latest diagnosis per student" },
    { label: "Diagnosis accuracy", value: m.avgAccuracyRating === null ? "–" : `${num(m.avgAccuracyRating)}/5`, sub: `${m.accuracyResponses} ratings` },
    {
      label: "Job-search coach cost",
      value: usd(m.coach.costUsd),
      sub: `${m.coach.calls} calls · included in student totals${m.coach.estimated ? " · includes estimates" : ""}${m.coach.unpriced ? ` · ${m.coach.unpriced} unpriced` : ""}`,
    },
    { label: "Avg LLM cost / student", value: usd(m.avgCostPerStudent), sub: m.unpricedCalls ? `${m.unpricedCalls} calls have no price set (LLM_PRICES)` : m.costEstimated ? "includes mock estimates" : `${m.totalLlmCalls} calls` },
  ];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader eyebrow="Admin" title="Pilot dashboard"><p className="text-sm">AI provider: {providerLabel()}</p></PageHeader>
        <a href="/api/admin/export" className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-slate-100">Export anonymised CSV</a>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map((t) => (
          <Card key={t.label} className="!p-4">
            <p className="text-xs font-medium uppercase text-slate-500">{t.label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{t.value}</p>
            <p className="text-xs text-slate-500">{t.sub}</p>
          </Card>
        ))}
      </div>
      <Card>
        <h2 className="font-semibold">Job-search outcomes</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500"><tr><th className="py-2 pr-3">Checkpoint</th><th className="pr-3">Responses</th><th className="pr-3">Avg applications</th><th className="pr-3">Avg interviews</th><th className="pr-3">Avg offers</th><th>Employed</th></tr></thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {(["day14", "day45"] as const).map((k) => {
                const o = m.outcomes[k];
                return <tr key={k}><td className="py-2 pr-3">{k === "day14" ? "Day 14" : "Day 45"}</td><td className="pr-3">{o.responses}</td><td className="pr-3">{num(o.avgApplications)}</td><td className="pr-3">{num(o.avgInterviews)}</td><td className="pr-3">{num(o.avgOffers)}</td><td>{pct(o.employedRate)}</td></tr>;
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <Card>
        <h2 className="font-semibold">LLM cost per full flow</h2>
        <p className="text-sm text-slate-500">Diagnosis + plan + 6-question interview, grouped by diagnosis.</p>
        {m.fullFlows.length === 0 ? <p className="mt-3 text-sm text-slate-500">No completed full flows yet.</p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500"><tr><th className="py-2 pr-3">Diagnosis</th><th className="pr-3">LLM calls</th><th>Cost (USD)</th></tr></thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {m.fullFlows.map((f) => <tr key={f.diagnosisId}><td className="py-2 pr-3 font-mono text-xs">{f.diagnosisId.slice(0, 8)}</td><td className="pr-3">{f.calls}</td><td>{usd(f.cost)}{f.estimated ? " (est.)" : ""}</td></tr>)}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
