import { expect, it, vi } from "vitest";
import { coachDay } from "@/lib/coach/quota";
import { pilotMetrics, exportRows } from "@/lib/admin/metrics";

const calls = [
  { task: "diagnose", costUsd: 1 },
  { task: "plan", costUsd: 2 },
  { task: "interview_summary", costUsd: 3 },
  { task: "job_search_coach", costUsd: 4, estimated: true },
  { task: "job_search_coach", costUsd: 0, priced: false },
];
const diagnosis = {
  id: "d", userId: "s", user: { role: "student" }, createdAt: new Date(),
  targetJob: {}, plans: [], outcomes: [], interviews: [], gapsJson: "[]",
};

vi.mock("@/lib/privacy/anonymise", () => ({ pseudonym: () => "anonymous" }));
vi.mock("@/lib/db", () => ({
  prisma: {
    user: { findMany: async () => [{ id: "s", consents: [], diagnoses: [diagnosis] }] },
    diagnosis: { findMany: async () => [diagnosis] },
    event: { findMany: async () => calls.map((call) => ({
      userId: "s", propsJson: JSON.stringify({ ...call, diagnosisId: "d" }),
    })) },
    feedback: { findMany: async () => [] },
    outcome: { findMany: async () => [] },
  },
}));

it("resets the daily budget at midnight UTC+8, including across years", () => {
  const boundary = new Date("2026-12-31T16:00:00Z");
  expect(coachDay(new Date(boundary.getTime() - 1)).lt).toEqual(boundary);
  expect(coachDay(boundary).gte).toEqual(boundary);
});

it("separates coach costs from full flows and keeps the inclusive total in the CSV", async () => {
  const metrics = await pilotMetrics();
  expect(metrics.coach).toEqual({ calls: 2, costUsd: 4, unpriced: 1, estimated: true });
  expect(metrics.fullFlows).toEqual([{ diagnosisId: "d", cost: 6, calls: 3, estimated: false }]);
  expect(metrics.avgCostPerStudent).toBe(10);
  expect((await exportRows())[0]).toMatchObject({
    coach_calls: 2, coach_cost_usd: "4.00000", coach_unpriced_calls: 1, llm_cost_usd: "10.00000",
  });
});
