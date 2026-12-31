import { prisma } from "@/lib/db";
import { requireUser, hasConsent } from "@/lib/auth/session";
import { recommend } from "./nextStep";
import { getRole, skillName } from "@/lib/skills/taxonomy";
import type { GapRecord } from "@/lib/diagnosis/service";
export async function brief(id: string) {
  const user = await requireUser();
  if (typeof id !== "string" || !(await hasConsent(user.id))) return null;
  const d = await prisma.diagnosis.findFirst({
    where: { id, userId: user.id },
    include: { targetJob: true, plans: true, interviews: true, outcomes: { orderBy: { createdAt: "desc" } } },
  });
  if (!d) return null;
  const last = d.outcomes[0],
    gap = (JSON.parse(d.gapsJson) as GapRecord[])[0];
  const next = recommend({
    age: Math.floor((Date.now() - +d.createdAt) / 86400000),
    planned: !!d.plans.length,
    open: d.interviews.some((i) => i.status === "in_progress"),
    finished: d.interviews.some((i) => i.status === "completed"),
    days: d.outcomes.map((o) => o.checkpointDay),
    applications: last?.applications ?? 0,
    interviews: last?.interviews ?? 0,
    offers: last?.offers ?? 0,
    employed: last?.employed ?? false,
  });
  return {
    next,
    userId: user.id,
    role: getRole(d.targetJob.roleKey).title,
    skill: gap ? skillName(gap.skillId) : "Review supporting evidence",
    hours: d.targetJob.weeklyHours,
  };
}
