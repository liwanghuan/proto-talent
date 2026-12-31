import { z } from "zod";
import { JSON_RULES, type LlmTask } from "../task";
export const PROMPT_VERSION = "daily-brief@1";
const schema = z.object({ steps: z.array(z.string().trim().min(3).max(350)).length(3) });
type Input = { role: string; skill: string; hours: number; action: string };
export const dailyBrief: LlmTask<Input, z.infer<typeof schema>> = {
  name: "daily_brief",
  tier: "light",
  temperature: 0.4,
  maxTokens: 850,
  schema,
  promptVersion: PROMPT_VERSION,
  system: `Write three concrete five-minute steps toward the suggested action for this graduate. Use their skill focus when relevant. No invented achievements, numbers about past work or URLs. Return {"steps":["...","...","..."]}. ${JSON_RULES}`,
  buildUser: (i) => JSON.stringify(i),
  mock: (i) => ({
    steps: [
      i.action,
      "Pick an example related to " + i.skill,
      "Write one question to revisit this week for " + i.role,
    ],
  }),
};
