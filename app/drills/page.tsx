import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { parseScores } from "@/lib/views";
import { questionScore } from "@/lib/interview/engine";
import { PageHeader } from "@/components/ui";
import Review from "./Review";
export default async function Page({ searchParams }: { searchParams: Promise<{ diagnosis?: string }> }) {
  const user = await requireUser(),
    { diagnosis } = await searchParams;
  const turns = await prisma.interviewTurn.findMany({
    where: {
      scoresJson: { not: null },
      session: { status: "completed", diagnosis: { userId: user.id, id: diagnosis } },
    },
    orderBy: { createdAt: "desc" },
  });
  const rows = turns
    .map((t) => ({
      id: t.id,
      question: t.question,
      answer: t.answer ?? "",
      scores: parseScores(t.scoresJson)!,
      kind: t.questionType,
      day: t.createdAt.toISOString().slice(0, 10),
    }))
    .sort((a, b) => questionScore(a.scores) - questionScore(b.scores));
  return (
    <>
      <PageHeader title="Interview notebook" eyebrow="Targeted practice" />
      <Review rows={rows} />
    </>
  );
}
