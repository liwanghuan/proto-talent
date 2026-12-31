import { it, expect } from "vitest";
import { profiles, rankRoles } from "@/lib/skills/explore";
it("uses the same resume and respects interest and time", () => {
  const rows = profiles("");
  expect(rows).toHaveLength(3);
  expect(rows.every((r) => r.coverage === 0)).toBe(true);
  expect(rankRoles(rows, rows[2].id, 30)[0].id).toBe(rows[2].id);
  expect(rankRoles(rows, "", 1)[0].weeks).toBeGreaterThan(rankRoles(rows, "", 20)[0].weeks);
});
