import { it, expect } from "vitest";
import { keywordScan } from "@/lib/skills/keywords";
import { getRole } from "@/lib/skills/taxonomy";
it("checks standalone JD terms without equating related tools", () => {
  const rows = keywordScan(getRole("backend_engineer"), "Go and SQL with Docker", "Google PostgreSQL DOCKER");
  expect(rows.find((r) => r.term === "go")?.found).toBe(false);
  expect(rows.find((r) => r.term === "sql")?.related).toContain("postgresql");
  expect(rows.find((r) => r.term === "docker")?.found).toBe(true);
});
