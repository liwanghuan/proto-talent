import { afterEach, expect, it, vi } from "vitest";
import { remainingQuestions } from "@/lib/coach/quota";

vi.mock("@/lib/db", () => ({ prisma: { event: { count: async () => 0 } } }));

afterEach(() => {
  vi.unstubAllEnvs();
});

it.each([
  [undefined, 20],
  ["", 20],
  ["  \t ", 20],
  ["0", 0],
  [" 7 ", 7],
  ["-1", 20],
  ["1.5", 20],
  ["invalid", 20],
] as const)("COACH_DAILY_LIMIT=%j allows %i questions before use", async (value, expected) => {
  vi.stubEnv("COACH_DAILY_LIMIT", value);
  expect(await remainingQuestions("student")).toBe(expected);
});
