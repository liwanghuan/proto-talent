import { prisma } from "@/lib/db";
import { Card, Bar } from "@/components/ui";
import { getRole, skillName } from "@/lib/skills/taxonomy";
import { parsePlan, parseScores } from "@/lib/views";
import { sessionScore } from "@/lib/interview/engine";
import type { SkillAssessmentRecord } from "@/lib/diagnosis/service";
import type { Diagnosis, Plan, TargetJob } from "@prisma/client";
import Link from "next/link";

type Row = Diagnosis & { plans: Plan[]; targetJob: TargetJob };
function Radar({ skills }: { skills: SkillAssessmentRecord[] }) {
  const point = (i: number, value: number) => {
    const angle = (i * 2 * Math.PI) / skills.length;
    return [100 + value * Math.sin(angle), 100 - value * Math.cos(angle)].map((x) => x.toFixed(2)).join(",");
  };
  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label="Skill coverage by numbered axis"
      className="mx-auto w-full max-w-48"
    >
      {[20, 40, 60, 80].map((r) => (
        <polygon key={r} points={skills.map((_, i) => point(i, r)).join(" ")} fill="none" stroke="#cbd5e1" />
      ))}
      {skills.map((s, i) => (
        <g key={s.skillId}>
          <polyline points={"100,100 " + point(i, 80)} stroke="#cbd5e1" />
          <text
            x={point(i, 93).split(",")[0]}
            y={point(i, 93).split(",")[1]}
            fontSize="10"
            dominantBaseline="middle"
            textAnchor="middle"
          >
            {i + 1}
          </text>
        </g>
      ))}
      <polygon
        points={skills.map((s, i) => point(i, s.coverage * 80)).join(" ")}
        fill="#0d948836"
        stroke="#0f766e"
        strokeWidth="2"
      />
    </svg>
  );
}
export default async function Dashboard({ userId, rows }: { userId: string; rows: Row[] }) {
  const latest = rows[0],
    role = latest.targetJob.roleKey;
  const skills = (JSON.parse(latest.skillAssessmentsJson) as SkillAssessmentRecord[]).slice(0, 8);
  const history = rows
    .filter((r) => r.targetJob.roleKey === role && r.targetJob.jdText === latest.targetJob.jdText)
    .slice(0, 6)
    .reverse();
  const plan = [...latest.plans].sort((a, b) => +b.createdAt - +a.createdAt)[0];
  const [tasks, apps, sessions] = await Promise.all([
    plan
      ? prisma.event.count({ where: { userId, name: "plan_task_done", id: { startsWith: "task:" + plan.id + ":" } } })
      : 0,
    prisma.event.findMany({ where: { userId, name: "job_application" }, select: { propsJson: true } }),
    prisma.interviewSession.findMany({
      where: { diagnosis: { userId, targetJob: { roleKey: role } }, status: "completed" },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { turns: { select: { scoresJson: true } } },
    }),
  ]);
  const total = plan ? parsePlan(plan.planJson).weeks.reduce((n, w) => n + w.tasks.length, 0) : 0;
  const stages = apps.map((a) => JSON.parse(a.propsJson).stage);
  const scores = sessions
    .reverse()
    .map((s) => ({
      id: s.id,
      date: s.createdAt,
      score: sessionScore(s.turns.flatMap((t) => parseScores(t.scoresJson) ?? [])),
    }));
  return (
    <section className="mb-6 space-y-4" aria-label="Personal dashboard">
      <Card>
        <p className="text-xs uppercase tracking-wider text-teal-700">Latest diagnosis · {getRole(role).title}</p>
        <h2 className="mt-1 text-xl font-bold">Your progress</h2>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <div>
            <h3 className="mb-2 font-medium">Readiness · same job description</h3>
            {history.map((r) => (
              <Link key={r.id} href={"/diagnosis/" + r.id} className="my-2 block text-sm">
                {r.createdAt.toISOString().slice(0, 10)} · {r.readinessScore}/100
                <Bar value={r.readinessScore} max={100} />
              </Link>
            ))}
            <h3 className="mt-4 font-medium">Interview scores · same role</h3>
            {!scores.length && <p className="text-sm text-slate-500">Complete a mock interview to see results.</p>}
            {scores.map((s) => (
              <div className="my-2 text-sm" key={s.id}>
                {s.date.toISOString().slice(0, 10)} · {s.score?.toFixed(1) ?? "—"}/5
                <Bar value={s.score ?? 0} max={5} />
              </div>
            ))}
            <Link className="mt-4 block font-medium text-brand" href={"/plan/" + latest.id}>
              {total ? "Learning plan · " + tasks + "/" + total + " tasks" : "Create a learning plan →"}
            </Link>
            {!!total && <Bar value={tasks} max={total} />}
          </div>
          <div>
            <h3 className="font-medium">Skill coverage</h3>
            {skills.length >= 3 && <Radar skills={skills} />}
            {!skills.length && <p>No mapped skills yet.</p>}
            {skills.map((s, i) => (
              <p key={s.skillId} className="flex justify-between gap-2 text-sm">
                <span>
                  {i + 1}. {skillName(s.skillId)}
                </span>
                <span>{Math.round(s.coverage * 100)}%</span>
              </p>
            ))}
          </div>
        </div>
        {!!apps.length && (
          <p className="mt-4 border-t pt-3">
            All roles · {stages.filter((s) => s !== "Saved").length} applications ·{" "}
            {stages.filter((s) => s === "Offer").length} offers
          </p>
        )}
      </Card>
    </section>
  );
}
