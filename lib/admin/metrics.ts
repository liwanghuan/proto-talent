import { prisma } from "@/lib/db";
import { pseudonym } from "@/lib/privacy/anonymise";
import { questionScore, sessionScore } from "@/lib/interview/engine";
import type { TurnScore } from "@/lib/llm/schemas/interview";
import type { GapRecord } from "@/lib/diagnosis/service";

interface LlmEventProps {
  task?: string;
  costUsd?: number;
  inputTokens?: number;
  outputTokens?: number;
  diagnosisId?: string;
  estimated?: boolean;
  priced?: boolean;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

async function llmEvents() {
  const events = await prisma.event.findMany({ where: { name: "llm_call" }, select: { userId: true, propsJson: true } });
  return events.map((e) => ({ userId: e.userId, ...(JSON.parse(e.propsJson) as LlmEventProps) }));
}

export async function pilotMetrics() {
  const students = await prisma.user.findMany({
    where: { role: "student" },
    include: {
      consents: true,
      diagnoses: { include: { interviews: { include: { turns: true } }, plans: true }, orderBy: { createdAt: "desc" } },
    },
  });
  const consented = students.filter((s) => s.consents.length > 0);
  const withDiagnosis = students.filter((s) => s.diagnoses.length > 0);
  const withInterview = withDiagnosis.filter((s) => s.diagnoses.some((d) => d.interviews.some((i) => i.status === "completed")));
  const accuracy = await prisma.feedback.findMany({ where: { targetType: "diagnosis" }, select: { rating: true } });
  const outcomes = await prisma.outcome.findMany();
  const events = await llmEvents();

  const studentIds = new Set(students.map((s) => s.id));
  const studentEvents = events.filter((e) => e.userId && studentIds.has(e.userId));
  const coachCalls = studentEvents.filter((e) => e.task === "job_search_coach");
  const totalCost = studentEvents.reduce((s, e) => s + (e.costUsd ?? 0), 0);
  const costUsers = new Set(studentEvents.map((e) => e.userId)).size;

  const byCheckpoint = (day: number) => {
    const rows = outcomes.filter((o) => o.checkpointDay === day);
    return {
      responses: rows.length,
      avgApplications: mean(rows.map((r) => r.applications)),
      avgInterviews: mean(rows.map((r) => r.interviews)),
      avgOffers: mean(rows.map((r) => r.offers)),
      employedRate: rows.length ? rows.filter((r) => r.employed).length / rows.length : null,
    };
  };

  // Full-flow cost = diagnosis + plan + interview calls tagged with the same diagnosisId.
  const costByDiagnosis = new Map<string, { cost: number; calls: number; tasks: Set<string>; estimated: boolean }>();
  for (const e of events) {
    if (!e.diagnosisId || e.task === "job_search_coach") continue;
    const row = costByDiagnosis.get(e.diagnosisId) ?? { cost: 0, calls: 0, tasks: new Set<string>(), estimated: false };
    row.cost += e.costUsd ?? 0;
    row.calls += 1;
    if (e.task) row.tasks.add(e.task);
    row.estimated ||= Boolean(e.estimated);
    costByDiagnosis.set(e.diagnosisId, row);
  }
  const fullFlows = [...costByDiagnosis.entries()]
    .filter(([, r]) => r.tasks.has("diagnose") && r.tasks.has("plan") && r.tasks.has("interview_summary"))
    .map(([diagnosisId, r]) => ({ diagnosisId, cost: r.cost, calls: r.calls, estimated: r.estimated }));

  return {
    signups: students.length,
    consented: consented.length,
    diagnosisCompletionRate: consented.length ? withDiagnosis.length / consented.length : null,
    interviewCompletionRate: withDiagnosis.length ? withInterview.length / withDiagnosis.length : null,
    avgReadiness: mean(withDiagnosis.map((s) => s.diagnoses[0].readinessScore)),
    avgAccuracyRating: mean(accuracy.map((a) => a.rating)),
    accuracyResponses: accuracy.length,
    outcomes: { day14: byCheckpoint(14), day45: byCheckpoint(45) },
    avgCostPerStudent: costUsers ? totalCost / costUsers : null,
    coach: {
      calls: coachCalls.length,
      costUsd: coachCalls.reduce((sum, e) => sum + (e.costUsd ?? 0), 0),
      estimated: coachCalls.some((e) => e.estimated),
      unpriced: coachCalls.filter((e) => e.priced === false || e.costUsd == null).length,
    },
    totalLlmCalls: events.length,
    costEstimated: events.some((e) => e.estimated),
    unpricedCalls: events.filter((e) => e.priced === false).length,
    fullFlows,
  };
}

/** Anonymised export: no names, emails or raw resume text (SKILL.md §5.9). */
export async function exportRows() {
  const diagnoses = await prisma.diagnosis.findMany({
    include: { targetJob: true, plans: true, interviews: { include: { turns: true } }, outcomes: true, user: true },
    orderBy: { createdAt: "asc" },
  });
  const feedback = await prisma.feedback.findMany({ where: { targetType: "diagnosis" } });
  const events = await llmEvents();
  return diagnoses
    .filter((d) => d.user.role === "student")
    .map((d) => {
      const completed = d.interviews.find((i) => i.status === "completed");
      const scores = completed ? completed.turns.flatMap((t) => (t.scoresJson ? [JSON.parse(t.scoresJson) as TurnScore] : [])) : [];
      const o14 = d.outcomes.find((o) => o.checkpointDay === 14);
      const o45 = d.outcomes.find((o) => o.checkpointDay === 45);
      const gaps = JSON.parse(d.gapsJson) as GapRecord[];
      const calls = events.filter((e) => e.diagnosisId === d.id);
      const coach = calls.filter((e) => e.task === "job_search_coach");
      const cost = calls.reduce((s, e) => s + (e.costUsd ?? 0), 0);
      return {
        student: pseudonym(d.userId),
        diagnosis_month: d.createdAt.toISOString().slice(0, 7),
        role: d.targetJob.roleKey,
        weekly_hours: d.targetJob.weeklyHours,
        readiness_score: d.readinessScore,
        top_gaps: gaps.slice(0, 3).map((g) => g.skillId).join("|"),
        gap_count: gaps.length,
        plan_weeks: d.plans[0]?.weeks ?? "",
        interview_status: completed ? "completed" : d.interviews[0]?.status ?? "not_started",
        interview_score: scores.length ? sessionScore(scores)!.toFixed(2) : "",
        min_question_score: scores.length ? Math.min(...scores.map(questionScore)).toFixed(2) : "",
        accuracy_rating: feedback.find((f) => f.targetId === d.id)?.rating ?? "",
        d14_applications: o14?.applications ?? "", d14_interviews: o14?.interviews ?? "", d14_offers: o14?.offers ?? "", d14_employed: o14 ? String(o14.employed) : "",
        d45_applications: o45?.applications ?? "", d45_interviews: o45?.interviews ?? "", d45_offers: o45?.offers ?? "", d45_employed: o45 ? String(o45.employed) : "",
        llm_cost_usd: cost.toFixed(5),
        coach_calls: coach.length,
        coach_cost_usd: coach.reduce((sum, e) => sum + (e.costUsd ?? 0), 0).toFixed(5),
        coach_unpriced_calls: coach.filter((e) => e.priced === false || e.costUsd == null).length,
        coach_estimated: coach.some((e) => e.estimated),
        model_version: d.modelVersion,
        prompt_version: d.promptVersion,
      };
    });
}

export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "no_data\n";
  const headers = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => cell(r[h])).join(","))].join("\n") + "\n";
}
