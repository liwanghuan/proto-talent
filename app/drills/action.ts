"use server";
import { requireUser, hasConsent } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { redactContacts } from "@/lib/privacy/redact";
import { reserveTool } from "@/lib/toolBudget";
import { runTask } from "@/lib/llm/client";
import { interviewScoreTask } from "@/lib/llm/prompts/interviewScore";
import type { QuestionType } from "@/lib/llm/schemas/interview";
export async function grade(id: string, text: string) {
  const user = await requireUser();
  if (
    typeof id !== "string" ||
    typeof text !== "string" ||
    !text.trim() ||
    text.length > 5000 ||
    !(await hasConsent(user.id))
  )
    return null;
  const turn = await prisma.interviewTurn.findFirst({
    where: { id, session: { status: "completed", diagnosis: { userId: user.id } } },
  });
  if (!turn || !turn.scoresJson || !(await reserveTool(user.id, "practice_request"))) return null;
  const result = await runTask(
    interviewScoreTask,
    {
      questionType: turn.questionType as QuestionType,
      skillId: turn.skillId,
      question: redactContacts(turn.question),
      answer: redactContacts(text.trim()),
    },
    { userId: user.id },
  );
  return result.data;
}
