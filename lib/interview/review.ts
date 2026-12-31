import type { TurnScore } from "@/lib/llm/schemas/interview";
export const dimensions = ["relevance", "depth", "structure", "accuracy"] as const;
export function weakest(scores: TurnScore) {
  return dimensions.reduce((weak, d) => (scores[d].score < scores[weak].score ? d : weak));
}
export const drills = {
  relevance: "Answer the question in your first sentence. Follow it with one relevant example.",
  depth: "Explain one technical choice, an alternative and the trade-off.",
  structure: "Use STAR. Describe the situation, your task, your own actions and the result.",
  accuracy: "Separate what you measured from assumptions. Explain how you verified the result.",
};
