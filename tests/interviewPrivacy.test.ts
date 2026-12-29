import { beforeEach, expect, it, vi } from "vitest";
import { submitAnswer } from "@/lib/interview/service";

const { read, save, run } = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn(), run: vi.fn() }));
vi.mock("@/lib/db", () => ({
  prisma: {
    interviewSession: { findUniqueOrThrow: read, update: vi.fn() },
    interviewTurn: { update: save },
  },
}));
vi.mock("@/lib/llm/client", () => ({ runTask: run }));
vi.mock("@/lib/events", () => ({ track: vi.fn() }));

const contact = "student@example.com +65 9123 4567 https://github.com/student";
const masked = "[email removed] [phone removed] [profile link removed]";
const turn = {
  id: "turn", index: 0, questionType: "technical", question: "Explain the API",
  followUpCount: 0, scoresJson: null,
  exchangesJson: JSON.stringify([{ role: "student", text: "In 2022-2024 " + contact }]),
};

beforeEach(() => {
  vi.clearAllMocks();
  read.mockResolvedValue({ status: "in_progress", diagnosisId: "d", turns: [turn] });
});

it("filters the latest reply and saved history before follow-up and persistence", async () => {
  run.mockResolvedValueOnce({ data: { follow_up: "Clarify " + contact } });
  await submitAnswer("session", "student", contact);
  const expected = "In 2022-2024 " + masked + "\n\n" + masked;
  expect(run.mock.calls[0][1].answer).toBe(expected);
  const { data } = save.mock.calls[0][0];
  expect(data.answer).toBe(expected);
  expect(JSON.parse(data.exchangesJson).map((e: { text: string }) => e.text))
    .toEqual(["In 2022-2024 " + masked, masked, "Clarify " + masked]);
});

it("protects grading and the final summary, including previously completed answers", async () => {
  const prior = { ...turn, question: contact, answer: contact, scoresJson: JSON.stringify({
    depth: { score: 3, justification: contact },
  }) };
  read.mockResolvedValueOnce({ status: "in_progress", diagnosisId: "d", turns: [prior, turn] })
    .mockResolvedValueOnce({ diagnosisId: "d", turns: [prior] });
  run.mockResolvedValueOnce({ data: {} }).mockResolvedValueOnce({ data: {} });
  await submitAnswer("session", "student", "We reviewed the architecture and documented our decisions. ".repeat(5) + contact);
  expect(run).toHaveBeenCalledTimes(2);
  expect(run.mock.calls[0][1].answer).toContain(masked);
  expect(run.mock.calls[1][1].turns[0]).toMatchObject({
    question: masked, answer: masked, scores: { depth: { score: 3, justification: masked } },
  });
  expect(JSON.stringify([run.mock.calls, save.mock.calls])).not.toMatch(/example\.com|9123|github\.com/i);
});
