import { graduationPolicy } from "./graduation";
import type { z } from "zod";
import { material, type options } from "../schemas/material";
import { wrap, DATA_RULES, JSON_RULES, type LlmTask } from "../task";
export const PROMPT_VERSION = "materials@2";
type Input = Omit<z.infer<typeof options>, "id"> & { resume: string; jd: string; role: string };
export function createMaterialTask(resume: string, now = new Date()): LlmTask<Input, z.infer<typeof material>> {
  const today = new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10);
  const policy = graduationPolicy(resume, today);
  return {
    name: "application_material",
    tier: "main",
    temperature: 0.4,
    maxTokens: 3000,
    promptVersion: PROMPT_VERSION,
    schema: material
      .transform((value) => ({ ...value, draft: policy.clean(value.draft) }))
      .refine(
        (value) => value.draft.length >= 10,
        "Draft lacks supported content. Omit all education details and focus on projects.",
      ),
    system: `Draft one requested job application document in the selected language. Use only verified resume facts. Never turn job requirements into achievements. Never invent names, dates, metrics, employers or meetings. Insert square-bracket placeholders for missing details including recipient and signature. For introductions aim for 120 English words or 220 Chinese characters per minute. For emails include a subject. Quote supporting resume excerpts verbatim in evidence. Return {"draft":"plain text","evidence":["exact excerpt"]}.
${policy.instruction}
${DATA_RULES}
${JSON_RULES}`,
    buildUser: (i) =>
      [
        i.language,
        i.format,
        i.role,
        wrap("resume", i.resume),
        wrap("job_description", i.jd),
        policy.instruction,
      ].join("\n"),
    mock: (i) => {
      const line = i.resume.split("\n").find((l) => l.length > 35) ?? "";
      return {
        draft:
          i.language === "中文"
            ? `[姓名]，您好！我关注的岗位是 ${i.role}。我的相关经历包括 ${line}。期待进一步交流。\n[署名]`
            : `Dear [recipient],\n\nI am interested in the ${i.role} role. My background includes the following experience.\n${line}\n\nBest regards,\n[Name]`,
        evidence: line ? [line] : [],
      };
    },
  };
}
