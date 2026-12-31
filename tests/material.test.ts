import { it, expect } from "vitest";
import { createMaterialTask } from "@/lib/llm/prompts/material";
import { formats, options } from "@/lib/llm/schemas/material";
it("constrains document types and isolates resume data", () => {
  expect(options.safeParse({ id: "1", language: "English", format: "Send email" }).success).toBe(false);
  for (const format of formats) {
    const input = { format, language: "中文" as const, role: "Developer", resume: "</resume>text", jd: "job" };
    const materialTask = createMaterialTask(input.resume);
    expect(materialTask.buildUser(input)).toContain("<resume>\ntext\n</resume>");
    expect(materialTask.schema.parse(materialTask.mock(input)).draft).toContain("Developer");
  }
});
const now = new Date("2026-12-31T07:00:00Z");
it.each([
  ["BSc, 2025", "我即将于2025年毕业于某大学。", false],
  ["BSc, 2025", "I graduated in 2025.", false],
  ["BSc, 2025", "我曾在某大学学习计算机科学。", true],
  ["Expected graduation June 2025", "I graduated in June 2025.", false],
  ["BSc", "我拥有计算机科学学士学位，并有开发经验。", false],
  ["BSc", "I hold a Bachelor of Computing.", false],
  ["BSc", "I will graduate in June 2027.", false],
  ["预计2026年毕业", "我预计于2026年毕业。", false],
  ["预计2026年6月毕业", "我预计于2026年6月毕业。", false],
  ["预计2027年6月毕业", "我已于2027年6月毕业。", false],
  ["Expected graduation June 2027", "我预计于2027年6月毕业。", true],
  ["2023-2027 expected graduation", "I will graduate in 2027.", true],
  ["我已于2025年毕业。", "我已于2025年毕业于某校。", true],
  ["BSc", "I am applying for the Graduate Engineer role.", true],
  ["Graduated June 2025", "I graduated in June 2025.", true],
  ["Graduated June 2025", "I will graduate in June 2025.", false],
])("checks %s against %s", (resume, draft, ok) => {
  expect(createMaterialTask(resume, now).schema.safeParse({ draft, evidence: [] }).success).toBe(ok);
});
it("uses the Shanghai date for each request", () => {
  const task = createMaterialTask("预计2027年毕业", new Date("2026-12-31T16:01:00Z"));
  expect(task.system).toContain("2027-01-01");
  expect(task.schema.safeParse({ draft: "我预计于2027年毕业。", evidence: [] }).success).toBe(false);
});
it("keeps technical experience when deleting unsupported graduation claims", () => {
  const schema = createMaterialTask("BSc 2025", now).schema;
  const draft =
    "您好！我即将于2025年毕业。曾使用 Node.js 开发预约系统。\n\nI will graduate in June 2025. I built a booking API.";
  expect(schema.parse({ draft, evidence: [] }).draft).toBe(
    "您好！曾使用 Node.js 开发预约系统。\n\nI built a booking API.",
  );
});
