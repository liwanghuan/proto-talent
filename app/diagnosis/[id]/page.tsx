import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser, ownedDiagnosis, hasConsent } from "@/lib/auth/session";
import { CONSENT_POINTS, CONSENT_VERSION } from "@/lib/privacy/consent";
import { ConsentForm } from "@/app/onboard/ConsentForm";
import { Badge, Bar, Card, LinkButton, PageHeader, ScoreRing, Steps } from "@/components/ui";
import { FeedbackRating } from "@/components/client";
import { JobCoach } from "@/components/JobCoach";
import { getRole, skillName } from "@/lib/skills/taxonomy";
import { diagnosisView } from "@/lib/views";
import { Keywords } from "@/components/Keywords";

export default async function DiagnosisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const d = await ownedDiagnosis(id, user);
  if (!d) notFound();
  const { gaps, skills, recommendations, jd, resume, rewrite } = diagnosisView(d);
  const role = getRole(d.targetJob.roleKey);
  const feedback = await prisma.feedback.findFirst({ where: { userId: user.id, targetType: "diagnosis", targetId: id } });
  const met = skills.filter((s) => s.coverage >= 1);

  return (
    <div className="space-y-5">
      <Steps current={1} diagnosisId={id} />
      <PageHeader eyebrow={`Diagnosis · ${role.title}`} title={jd.job_title || role.title} />

      <Card className="flex flex-col items-center gap-6 sm:flex-row">
        <ScoreRing score={d.readinessScore} />
        <div className="flex-1 space-y-2">
          <p className="text-slate-700">
            You show evidence for <strong>{met.length} of {skills.length}</strong> skills this JD asks for at the required level.
            Your score is calculated from your resume evidence, not guessed by AI. Each must-have skill counts double.
          </p>
          <h2 className="pt-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Top 3 recommendations</h2>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            {recommendations.map((r) => <li key={r}>{r}</li>)}
          </ol>
        </div>
      </Card>

      <Card>
        {d.userId === user.id && <Keywords roleKey={d.targetJob.roleKey} jd={d.targetJob.jdText} encrypted={d.resume.rawText} skills={skills} />}
        <h2 className="text-lg font-semibold">Priority gaps</h2>
        <p className="text-sm text-slate-500">Ranked by importance × how far you are from the required level. Up to 8 are shown.</p>
        {gaps.length === 0 && <p className="mt-4 text-emerald-700">No gaps: your resume covers every mapped requirement.</p>}
        <ul className="mt-4 divide-y divide-slate-100">
          {gaps.map((g, i) => (
            <li key={g.skillId} className="py-4" data-testid="gap">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-400">#{i + 1}</span>
                <span className="font-semibold">{skillName(g.skillId)}</span>
                <Badge tone={g.importance === "must" ? "red" : "slate"}>{g.importance === "must" ? "Must-have" : "Nice-to-have"}</Badge>
              </div>
              <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium uppercase text-slate-500">JD says</p>
                  <p className="italic text-slate-700">“{g.requirementText}”</p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase text-slate-500">Your resume</p>
                  {g.evidenceQuotes.length ? g.evidenceQuotes.map((q) => <p key={q} className="italic text-slate-700">“{q}”</p>) : <p className="text-slate-500">Not found in resume</p>}
                </div>
              </div>
              <div className="mt-2 flex items-center gap-3 text-xs text-slate-500">
                <span className="w-32 shrink-0">Level {g.evidenceLevel} of {g.requiredLevel} required</span>
                <Bar value={g.evidenceLevel} max={g.requiredLevel} tone={g.coverage < 0.5 ? "red" : "amber"} />
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <details>
          <summary className="cursor-pointer font-semibold">All assessed skills ({skills.length})</summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr><th className="py-2 pr-3">Skill</th><th className="pr-3">Importance</th><th className="pr-3">Evidence / required</th><th>Confidence</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {skills.map((s) => (
                  <tr key={s.skillId}>
                    <td className="py-2 pr-3">{skillName(s.skillId)}</td>
                    <td className="pr-3">{s.importance}</td>
                    <td className="pr-3 tabular-nums">{s.evidenceLevel} / {s.requiredLevel}</td>
                    <td>{s.evidenceLevel === 0 ? "n/a" : s.confidence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {jd.unmapped_skills.length > 0 && (
            <div className="mt-4 text-sm">
              <p className="font-medium">JD requirements outside our skills taxonomy (not scored):</p>
              <ul className="mt-1 list-disc pl-5 text-slate-600">{jd.unmapped_skills.map((u) => <li key={u.text}>{u.text}</li>)}</ul>
            </div>
          )}
        </details>
      </Card>

      <Card>
        <details>
          <summary className="cursor-pointer font-semibold">What we read from your resume</summary>
          <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            {(["education", "experience", "projects", "certifications"] as const).map((k) => (
              <div key={k}>
                <p className="text-xs font-medium uppercase text-slate-500">{k}</p>
                {resume[k].length ? <ul className="list-disc pl-5">{resume[k].map((it) => <li key={it.source_quote}>{it.title}</li>)}</ul> : <p className="text-slate-400">None found</p>}
              </div>
            ))}
            <div>
              <p className="text-xs font-medium uppercase text-slate-500">skills</p>
              <p>{resume.skills.map((s) => s.name).join(", ") || "None found"}</p>
            </div>
          </div>
        </details>
      </Card>

      {rewrite && rewrite.suggestions.length > 0 && (
        <Card>
          <h2 className="text-lg font-semibold">Resume wording suggestions</h2>
          <p className="text-sm text-slate-500">These only reword facts already in your resume. Replace every <code>[Please add: …]</code> with your real number, or remove it.</p>
          <ul className="mt-3 space-y-3">
            {rewrite.suggestions.map((s) => (
              <li key={s.original} className="rounded-lg border border-slate-200 p-3 text-sm">
                <p className="text-slate-500 line-through decoration-slate-300">{s.original}</p>
                <p className="mt-1 font-medium">{s.rewritten}</p>
                <p className="mt-1 text-xs text-slate-500">{s.reason}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {d.userId === user.id && (
        <Card>
          {await hasConsent(user.id) ? (
            <JobCoach diagnosisId={id} />
          ) : (
            <>
              <h2 className="mb-3 text-lg font-semibold">Review the updated consent form to use the job-search coach</h2>
              <ConsentForm points={CONSENT_POINTS} version={CONSENT_VERSION} />
            </>
          )}
        </Card>
      )}

      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <FeedbackRating targetType="diagnosis" targetId={id} initial={feedback?.rating} prompt="How accurate is this diagnosis?" />
        <LinkButton href={`/plan/${id}`}>Next: my plan →</LinkButton>
      </Card>
    </div>
  );
}


