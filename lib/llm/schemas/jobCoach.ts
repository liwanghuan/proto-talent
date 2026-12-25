import { z } from "zod";

const MAX_MESSAGE_LENGTH = 2000;
const MAX_REPLY_LENGTH = 4000;

export const JobCoachRequestSchema = z.object({
  message: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(MAX_REPLY_LENGTH),
      }),
    )
    .max(10)
    .default([]),
});

export const JobCoachReplySchema = z.object({
  reply: z.string().trim().min(1).max(MAX_REPLY_LENGTH),
  suggested_questions: z.array(z.unknown()).catch([]).transform((items) => {
    const questions = new Set<string>();
    for (const item of items) {
      if (typeof item !== "string") continue;
      const question = item.trim();
      if (question && question.length <= 180) questions.add(question);
      if (questions.size === 3) break;
    }
    return [...questions];
  }),
});

export type JobCoachRequest = z.infer<typeof JobCoachRequestSchema>;
export type JobCoachReply = z.infer<typeof JobCoachReplySchema>;
