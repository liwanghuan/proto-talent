// Manual smoke test. Uses three paid model turns and a synthetic profile, never student data.
import { randomBytes } from "node:crypto";
import { resolveProvider, runTask } from "../lib/llm/client";
import { jobCoachTask, type JobCoachMessage } from "../lib/llm/prompts/jobCoach";
import { PROVIDERS } from "../lib/llm/providers";

async function main() {
  const provider = resolveProvider();
  if ((provider !== "deepseek" && provider !== "qwen") || !process.env[PROVIDERS[provider].keyEnv]) {
    throw new Error("Set LLM_PROVIDER to deepseek or qwen and configure the matching API key in .env.");
  }

  const history: JobCoachMessage[] = [];
  const project = "Maple-" + randomBytes(4).toString("hex");
  const feature = "Cache-" + randomBytes(4).toString("hex");
  const questions = [
    `我在准备后端面试，练习项目代号为 ${project}。请建议一个测试任务，不要把它当成已完成的经历。`,
    `我想把测试任务用于模块 ${feature}。请先逐字写出上一轮的项目代号，再建议一个测试步骤。`,
    "请逐字列出我前两轮说的项目代号和模块代号，然后用一句话总结计划。",
  ];
  for (const [index, question] of questions.entries()) {
    const result = await runTask(jobCoachTask, {
      roleTitle: "Backend engineer", readinessScore: 60, resumeText: "Built a sample REST API.",
      jdText: "Write and test backend services.", gaps: [], recommendations: [], planSummary: null,
      history, question,
    });
    const reply = result.data.reply;
    console.log(result.modelVersion, question, reply);
    if ((index >= 1 && !reply.includes(project)) || (index === 2 && !reply.includes(feature))) {
      throw new Error(`Missing earlier context in turn ${index + 1}`);
    }
    history.push({ role: "user", content: question }, { role: "assistant", content: reply });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
