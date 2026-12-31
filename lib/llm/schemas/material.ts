import { z } from "zod";
export const formats = [
  "Cover letter",
  "Recruiter email",
  "Interview thank-you",
  "Application follow-up",
  "30-second introduction",
  "1-minute introduction",
  "3-minute introduction",
] as const;
export const options = z.object({
  id: z.string().min(1),
  format: z.enum(formats),
  language: z.enum(["English", "中文"]),
});
export const material = z.object({
  draft: z.string().trim().min(10).max(7000),
  evidence: z.array(z.string().max(600)).max(5),
});
