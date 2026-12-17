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
  suggested_questions: z.array(z.string().min(1).max(180)).min(1).max(3),
});

export type JobCoachRequest = z.infer<typeof JobCoachRequestSchema>;
export type JobCoachReply = z.infer<typeof JobCoachReplySchema>;
