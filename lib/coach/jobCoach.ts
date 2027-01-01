import { prisma } from "@/lib/db";
import { decrypt } from "@/lib/privacy/crypto";
import { redactContacts } from "@/lib/privacy/redact";
import { getRole, skillName } from "@/lib/skills/taxonomy";
import { runTask } from "@/lib/llm/client";
import { jobCoachTask, type JobCoachMessage } from "@/lib/llm/prompts/jobCoach";
import { PlanSchema } from "@/lib/llm/schemas/plan";
import { track } from "@/lib/events";
import { InterviewSummarySchema } from "@/lib/llm/schemas/interview";
import { RewriteSchema } from "@/lib/llm/schemas/rewrite";
import { ParsedJdSchema } from "@/lib/llm/schemas/jd";
import type { GapRecord, SkillAssessmentRecord } from "@/lib/diagnosis/service";

interface DiagnosisContext {
  id: string;
  readinessScore: number;
  gapsJson: string;
  recommendationsJson: string;
  skillAssessmentsJson: string;
  rewriteJson: string | null;
  targetJob: { roleKey: string; jdText: string; weeklyHours: number; parsedJson: string };
  resume: { rawText: string };
}

function planSummary(planJson: string | null): string | null {
  if (!planJson) return null;
  try {
    const parsed = PlanSchema.safeParse(JSON.parse(planJson));
    if (!parsed.success) return null;
    return parsed.data.weeks
      .map((week) => {
        const tasks = week.tasks.map((task) => `${task.title} (${task.hours}h)`).join("; ");
        const project = week.portfolio_project;
        return `Week ${week.week}: ${week.goal}\nTasks: ${tasks}` + (project ? `\nProject: ${project.title} — ${project.description}` : "");
      })
      .join("\n\n")
      .slice(0, 5000);
  } catch {
    return null;
  }
}

export async function answerWithJobCoach(
  diagnosis: DiagnosisContext,
  userId: string,
  question: string,
  history: JobCoachMessage[],
) {
  const [plan, interview] = await Promise.all([
    prisma.plan.findFirst({ where: { diagnosisId: diagnosis.id }, orderBy: { createdAt: "desc" } }),
    prisma.interviewSession.findFirst({
      where: { diagnosisId: diagnosis.id, status: "completed" },
      orderBy: { createdAt: "desc" },
      select: { summaryJson: true },
    }),
  ]);
  const skills = JSON.parse(diagnosis.skillAssessmentsJson) as SkillAssessmentRecord[];
  const jd = ParsedJdSchema.safeParse(JSON.parse(diagnosis.targetJob.parsedJson));
  const rewrite = RewriteSchema.safeParse(JSON.parse(diagnosis.rewriteJson ?? "null"));
  const feedback = InterviewSummarySchema.safeParse(JSON.parse(interview?.summaryJson ?? "null"));
  const gaps = JSON.parse(diagnosis.gapsJson) as GapRecord[];
  const recommendations = JSON.parse(diagnosis.recommendationsJson) as string[];
  const role = getRole(diagnosis.targetJob.roleKey);
  const result = await runTask(
    jobCoachTask,
    {
      roleTitle: role.title,
      readinessScore: diagnosis.readinessScore,
      resumeText: decrypt(diagnosis.resume.rawText).slice(0, 8000),
      jdText: diagnosis.targetJob.jdText.slice(0, 8000),
      gaps: gaps.slice(0, 8).map((gap) => ({
        skillId: gap.skillId,
        skillName: skillName(gap.skillId),
        importance: gap.importance,
        evidenceLevel: gap.evidenceLevel,
        requiredLevel: gap.requiredLevel,
      })),
      recommendations: recommendations.slice(0, 3),
      planSummary: planSummary(plan?.planJson ?? null),
      context: {
        weeklyHours: diagnosis.targetJob.weeklyHours,
        jobTitle: jd.success ? jd.data.job_title : role.title,
        unmappedSkills: jd.success ? jd.data.unmapped_skills.slice(0, 8) : [],
        skills: skills.slice(0, 20).map((skill) => ({
          name: skillName(skill.skillId),
          requirement: skill.requirementText.slice(0, 240),
          coverage: skill.coverage,
          evidence: skill.evidenceQuotes.slice(0, 2).map((quote) => quote.slice(0, 200)),
        })),
        rewriteSuggestions: rewrite.success ? rewrite.data.suggestions.slice(0, 3) : [],
        interviewFeedback: feedback.success
          ? { strengths: feedback.data.strengths, issues: feedback.data.main_issues }
          : null,
      },
      history: history.map(({ role, content }) => ({ role, content: redactContacts(content) })),
      question: redactContacts(question),
    },
    { userId, diagnosisId: diagnosis.id },
  );
  await track(userId, "job_coach_answered", { diagnosisId: diagnosis.id });
  return result.data;
}
