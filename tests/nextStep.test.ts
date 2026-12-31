import { it, expect } from "vitest";
import { recommend } from "@/lib/coach/nextStep";
const data = {
  age: 50,
  planned: true,
  finished: false,
  open: false,
  days: [],
  applications: 6,
  interviews: 0,
  offers: 0,
  employed: false,
};
it("prioritises an active interview and avoids stale check-ins", () => {
  expect(recommend({ ...data, open: true }).path).toBe("interview");
  expect(recommend(data).day).toBe(45);
  expect(recommend({ ...data, days: [45] }).path).toBe("diagnosis");
  expect(recommend({ ...data, employed: true }).path).toBe("report");
});
