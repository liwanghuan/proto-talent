import { redactContacts } from "@/lib/privacy/redact";
import { prisma } from "@/lib/db";
import { runTask } from "@/lib/llm/client";
import { interviewQuestionsTask } from "@/lib/llm/prompts/interviewQuestions";
import { interviewFollowUpTask } from "@/lib/llm/prompts/interviewFollowUp";
import { interviewScoreTask } from "@/lib/llm/prompts/interviewScore";
import { interviewSummaryTask, PROMPT_VERSION as SUMMARY_VERSION } from "@/lib/llm/prompts/interviewSummary";
import { getRole } from "@/lib/skills/taxonomy";
import { decrypt } from "@/lib/privacy/crypto";
import { track } from "@/lib/events";
import { decide, studentAnswer, type Exchange } from "./engine";
import type { TurnScore, QuestionType } from "@/lib/llm/schemas/interview";
import type { GapRecord } from "@/lib/diagnosis/service";

export async function startOrResume(diagnosisId: string, userId: string) {
  const existing = await prisma.interviewSession.findFirst({
    where: { diagnosisId, status: "in_progress" },
    orderBy: { createdAt: "desc" },
  });
  if (existing) return existing.id;

  const d = await prisma.diagnosis.findUniqueOrThrow({ where: { id: diagnosisId }, include: { targetJob: true, resume: true } });
  const gaps = JSON.parse(d.gapsJson) as GapRecord[];
  const ctx = { userId, diagnosisId };
  const qs = await runTask(
    interviewQuestionsTask,
    { role: getRole(d.targetJob.roleKey), gapSkillIds: gaps.map((g) => g.skillId), resumeText: redactContacts(decrypt(d.resume.rawText)), seed: diagnosisId },
    ctx,
  );
  // Order: behavioural, technical ×3, behavioural, resume deep-dive.
  const order: QuestionType[] = ["behavioural", "technical", "technical", "technical", "behavioural", "resume"];
  const pool = [...qs.data.questions];
  const ordered = order.map((t) => pool.splice(pool.findIndex((q) => q.type === t), 1)[0]);

  const session = await prisma.interviewSession.create({
    data: {
      diagnosisId, modelVersion: qs.modelVersion, promptVersion: qs.promptVersion,
      turns: {
        create: ordered.map((q, index) => ({
          index, questionType: q.type, skillId: q.skill_id, question: q.question,
          exchangesJson: JSON.stringify([{ role: "interviewer", text: q.question }] satisfies Exchange[]),
        })),
      },
    },
  });
  await track(userId, "interview_started", { diagnosisId, sessionId: session.id });
  return session.id;
}

export async function submitAnswer(sessionId: string, userId: string, reply: string) {
  const session = await prisma.interviewSession.findUniqueOrThrow({
    where: { id: sessionId },
    include: { turns: { orderBy: { index: "asc" } } },
  });
  if (session.status !== "in_progress") throw new Error("Session is not in progress");
  const turn = session.turns.find((t) => !t.scoresJson);
  if (!turn) throw new Error("No open question");

  const ctx = { userId, diagnosisId: session.diagnosisId };
  // Also cover exchanges saved before contact filtering was introduced.
  const exchanges = (JSON.parse(turn.exchangesJson) as Exchange[]).map((entry) => ({
    ...entry, text: redactContacts(entry.text),
  }));
  const question = redactContacts(turn.question);
  const cleanReply = redactContacts(reply);
  exchanges.push({ role: "student", text: cleanReply });
  const decision = decide(turn.followUpCount, cleanReply);

  if (decision.kind === "follow_up") {
    const fu = await runTask(
      interviewFollowUpTask,
      { question, answer: studentAnswer(exchanges), reason: decision.reason, followUpNumber: turn.followUpCount + 1 },
      ctx,
    );
    exchanges.push({ role: "interviewer", text: redactContacts(fu.data.follow_up) });
    await prisma.interviewTurn.update({
      where: { id: turn.id },
      data: { exchangesJson: JSON.stringify(exchanges), followUpCount: turn.followUpCount + 1, answer: studentAnswer(exchanges) },
    });
    return;
  }

  const answer = studentAnswer(exchanges);
  const score = await runTask(
    interviewScoreTask,
    { questionType: turn.questionType as QuestionType, skillId: turn.skillId, question, answer },
    ctx,
  );
  await prisma.interviewTurn.update({
    where: { id: turn.id },
    data: { exchangesJson: JSON.stringify(exchanges), answer, scoresJson: JSON.stringify(score.data) },
  });

  const remaining = session.turns.filter((t) => !t.scoresJson && t.id !== turn.id);
  if (remaining.length === 0) await finish(sessionId, userId);
}

async function finish(sessionId: string, userId: string) {
  const session = await prisma.interviewSession.findUniqueOrThrow({
    where: { id: sessionId },
    include: { turns: { orderBy: { index: "asc" } } },
  });
  const turns = session.turns.map((t) => ({
    index: t.index,
    type: t.questionType,
    question: redactContacts(t.question),
    answer: redactContacts(t.answer ?? ""),
    // Legacy scoring justifications can quote the original answer.
    scores: JSON.parse(t.scoresJson!, (_, value) =>
      typeof value === "string" ? redactContacts(value) : value,
    ) as TurnScore,
  }));
  const summary = await runTask(interviewSummaryTask, { turns }, { userId, diagnosisId: session.diagnosisId });
  await prisma.interviewSession.update({
    where: { id: sessionId },
    data: { status: "completed", summaryJson: JSON.stringify({ ...summary.data, promptVersion: SUMMARY_VERSION }) },
  });
  await track(userId, "interview_completed", { sessionId, diagnosisId: session.diagnosisId });
}

export async function abandon(sessionId: string, userId: string) {
  await prisma.interviewSession.update({ where: { id: sessionId }, data: { status: "abandoned" } });
  await track(userId, "interview_abandoned", { sessionId });
}
