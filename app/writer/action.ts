"use server";
import { requireUser, hasConsent } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { reserveTool } from "@/lib/toolBudget";
import { decrypt } from "@/lib/privacy/crypto";
import { redactContacts } from "@/lib/privacy/redact";
import { getRole } from "@/lib/skills/taxonomy";
import { options } from "@/lib/llm/schemas/material";
import { createMaterialTask } from "@/lib/llm/prompts/material";
import { runTask } from "@/lib/llm/client";
export async function write(input: unknown) {
  const user = await requireUser(),
    parsed = options.safeParse(input);
  if (!parsed.success || !(await hasConsent(user.id))) return null;
  const { id, format, language } = parsed.data;
  const d = await prisma.diagnosis.findFirst({
    where: { id, userId: user.id },
    include: { targetJob: true, resume: true },
  });
  if (!d || !(await reserveTool(user.id, "material_request"))) return null;
  const resume = redactContacts(decrypt(d.resume.rawText)).slice(0, 10000);
  const { data } = await runTask(
    createMaterialTask(resume),
    {
      format,
      language,
      resume,
      jd: redactContacts(d.targetJob.jdText).slice(0, 8000),
      role: getRole(d.targetJob.roleKey).title,
    },
    { userId: user.id },
  );
  return {
    draft: redactContacts(data.draft),
    evidence: data.evidence.filter((e) => e.trim() && resume.includes(e)),
  };
}
