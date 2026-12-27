import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { getRole, skillName } from "@/lib/skills/taxonomy";
import { diagnosisView } from "@/lib/views";
import { decrypt } from "@/lib/privacy/crypto";
import { PageHeader, Card, LinkButton } from "@/components/ui";
import { Editor } from "./Editor";
import { notFound } from "next/navigation";

export default async function Versions({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const { id: userId } = await requireUser();
  const { from, to } = await searchParams;
  const rows = await prisma.diagnosis.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, createdAt: true, targetJob: { select: { roleKey: true } } },
  });
  if (!rows.length) return <LinkButton href="/onboard">Start a diagnosis</LinkButton>;
  const target = rows.find((r) => r.id === (to || rows[0].id));
  if (!target) notFound();
  const base =
    from ||
    rows.slice(rows.indexOf(target) + 1).find((r) => r.targetJob.roleKey === target.targetJob.roleKey)?.id ||
    rows.find((r) => r.id !== target.id)?.id;
  const versions = await prisma.diagnosis.findMany({
    where: { userId, id: { in: base ? [target.id, base] : [target.id] } },
    include: { resume: true, targetJob: true },
  });
  const current = versions.find((d) => d.id === target.id);
  const previous = versions.find((d) => d.id === base);
  if (!current || (base && !previous)) notFound();
  const view = diagnosisView(current);
  const before = previous ? diagnosisView(previous) : null;
  const comparable =
    previous &&
    previous.targetJob.roleKey === current.targetJob.roleKey &&
    previous.targetJob.jdText === current.targetJob.jdText;
  const options = rows.map((r, i) => (
    <option value={r.id} key={r.id}>
      V{rows.length - i} · {getRole(r.targetJob.roleKey).title} · {r.createdAt.toISOString().slice(0, 10)}
    </option>
  ));
  const delta = current.readinessScore - (previous?.readinessScore ?? 0);
  return (
    <div className="space-y-5">
      <PageHeader title="Resume versions" eyebrow="Each diagnosis saves a snapshot" />
      <Card>
        <form className="flex flex-wrap items-end gap-3" action="/versions">
          {previous && (
            <label className="min-w-0">
              Baseline
              <select name="from" className="block w-full rounded border p-2" defaultValue={base}>
                {options}
              </select>
            </label>
          )}
          <label className="min-w-0">
            Selected
            <select name="to" className="block w-full rounded border p-2" defaultValue={target.id}>
              {options}
            </select>
          </label>
          <button className="rounded bg-brand p-2 text-white">Compare</button>
        </form>
        {!previous ? (
          <p className="my-3">Upload another version to see changes.</p>
        ) : previous.id === current.id ? (
          <p>Choose two different versions.</p>
        ) : (
          <>
            <h2 className="mt-4 font-bold">
              Readiness · {previous.readinessScore} → {current.readinessScore}
            </h2>
            <p>
              {comparable
                ? "Change: " + (delta > 0 ? "+" : "") + delta + " points"
                : "Different job descriptions or roles. Scores are not directly comparable."}
            </p>
            {Array.from(new Set([...before!.skills, ...view.skills].map((s) => s.skillId))).map((id) => {
              const a = before!.skills.find((s) => s.skillId === id),
                b = view.skills.find((s) => s.skillId === id);
              return (
                <div key={id} className="flex justify-between gap-2 border-b py-2 text-sm">
                  <span>
                    {skillName(id)}
                    {b && b.coverage < 1 ? " · gap" : ""}
                    {b?.evidenceLevel && !a?.evidenceLevel ? " · new evidence" : ""}
                  </span>
                  <span>
                    {a ? Math.round(a.coverage * 100) + "%" : "—"} → {b ? Math.round(b.coverage * 100) + "%" : "—"}
                  </span>
                </div>
              );
            })}
            <details className="mt-3">
              <summary>Baseline resume</summary>
              <p className="whitespace-pre-wrap break-words text-sm">{decrypt(previous.resume.rawText)}</p>
            </details>
          </>
        )}
      </Card>
      <Card>
        <Editor key={current.id} text={decrypt(current.resume.rawText)} suggestions={view.rewrite?.suggestions ?? []} />
      </Card>
      <LinkButton href="/onboard">Upload a new version</LinkButton>
    </div>
  );
}
