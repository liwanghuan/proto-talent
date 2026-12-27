import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser, hasConsent } from "@/lib/auth/session";
import { Badge, Card, LinkButton, PageHeader, scoreTone } from "@/components/ui";
import { getRole } from "@/lib/skills/taxonomy";

export default async function Home() {
  const user = await requireUser();
  const consent = await hasConsent(user.id);
  const diagnoses = await prisma.diagnosis.findMany({
    where: { userId: user.id },
    include: { targetJob: true, plans: true, interviews: true },
    orderBy: { createdAt: "desc" },
  });
  return (
    <div>
      <PageHeader eyebrow="Your workspace" title="Job readiness">
        <p>{user.email}</p>
      </PageHeader>
      <div className="mb-6">
        <LinkButton href="/onboard">{diagnoses.length ? "Start a new diagnosis" : consent ? "Start your diagnosis" : "Get started"}</LinkButton>
        <Link className="ml-3 inline-block py-2 font-medium text-brand" href="/applications">Track applications →</Link>
      </div>
      {diagnoses.length === 0 ? (
        <Card><p className="text-slate-600">No diagnoses yet. Upload your resume and a job description to get your readiness score.</p></Card>
      ) : (
        <div className="space-y-3">
          {diagnoses.map((d) => {
            const interview = d.interviews.find((i) => i.status === "completed") ?? d.interviews.find((i) => i.status === "in_progress");
            return (
              <Card key={d.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone={scoreTone(d.readinessScore)}>{d.readinessScore}/100</Badge>
                    <span className="font-semibold">{getRole(d.targetJob.roleKey).title}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {d.createdAt.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" })} · Plan {d.plans.length ? "ready" : "not started"} · Interview {interview?.status.replace("_", " ") ?? "not started"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-sm">
                  <Link className="text-brand underline" href={`/diagnosis/${d.id}`}>Diagnosis</Link>
                  <Link className="text-brand underline" href={`/plan/${d.id}`}>Plan</Link>
                  <Link className="text-brand underline" href={`/interview/${d.id}`}>Interview</Link>
                  <Link className="text-brand underline" href={`/report/${d.id}`}>Report</Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
