import { expect, it } from "vitest";
import { weakest } from "@/lib/interview/review";
it("targets the lowest dimension", () => {
  const high = { score: 4, justification: "Example" };
  expect(weakest({ depth: { ...high, score: 2 }, accuracy: high, relevance: high, structure: high })).toBe(
    "depth",
  );
});
