import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser, ownedDiagnosis } from "@/lib/auth/session";
import { Card, LinkButton, PageHeader, Steps } from "@/components/ui";
import { ActionButton } from "@/components/client";
import { InterviewResults } from "@/components/InterviewResults";
import { getRole } from "@/lib/skills/taxonomy";
import { InterviewChat } from "./InterviewChat";
import type { Exchange } from "@/lib/interview/engine";

export default async function InterviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const d = await ownedDiagnosis(id, user);
  if (!d) notFound();
  const role = getRole(d.targetJob.roleKey);
  const session = await prisma.interviewSession.findFirst({
    where: { diagnosisId: id },
    orderBy: { createdAt: "desc" },
    include: { turns: { orderBy: { index: "asc" } } },
  });

  const header = <PageHeader eyebrow={`Mock interview · ${role.title}`} title="Practise your interview" />;

  if (!session || session.status === "abandoned") {
    return (
      <div>
        <Steps current={3} diagnosisId={id} />
        {header}
        <Card>
          <p className="text-slate-700">6 questions: 2 behavioural, 3 technical that focus on your gaps, and 1 about your resume. If an answer is very short or vague, the interviewer will ask up to 2 follow-ups. Each answer is scored on relevance, depth, structure and accuracy.</p>
          {session?.status === "abandoned" && <p className="mt-2 text-sm text-amber-700">Your previous session was ended early.</p>}
          {d.userId === user.id && <ActionButton className="mt-4" endpoint={`/api/diagnosis/${id}/interview`} label="Start interview" pendingLabel="Preparing questions…" />}
        </Card>
      </div>
    );
  }

  if (session.status === "in_progress") {
    const turns = session.turns.map((t) => ({
      index: t.index, questionType: t.questionType, scored: Boolean(t.scoresJson),
      exchanges: JSON.parse(t.exchangesJson) as Exchange[],
    }));
    return (
      <div>
        <Steps current={3} diagnosisId={id} />
        {header}
        <InterviewChat sessionId={session.id} turns={turns} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Steps current={3} diagnosisId={id} />
      {header}
      <InterviewResults turns={session.turns} summaryJson={session.summaryJson} />
      {d.userId === user.id && <LinkButton href={`/drills?diagnosis=${id}`}>Review weak answers →</LinkButton>}
      <div className="flex flex-wrap justify-end gap-2">
        {d.userId === user.id && <ActionButton variant="secondary" endpoint={`/api/diagnosis/${id}/interview`} label="Practise again" pendingLabel="Preparing…" />}
        <LinkButton href={`/report/${id}`}>Next: full report →</LinkButton>
      </div>
    </div>
  );
}
