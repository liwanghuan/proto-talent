import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { it, expect, vi } from "vitest";

it("admits only three concurrent questions and isolates each student's allowance", async () => {
  const dir = await mkdtemp(join(tmpdir(), "coach-quota-"));
  const prisma = new PrismaClient({ datasourceUrl: "file:" + join(dir, "test.db") });
  vi.stubEnv("COACH_DAILY_LIMIT", "3");
  vi.doMock("@/lib/db", () => ({ prisma }));
  try {
    const { reserveQuestion, remainingQuestions } = await import("@/lib/coach/quota");
    await prisma.$executeRaw`CREATE TABLE "Event" (
      "id" TEXT PRIMARY KEY, "userId" TEXT, "name" TEXT, "createdAt" DATETIME
    )`;
    const results = await Promise.all(Array.from({ length: 10 }, () => reserveQuestion("student")));
    expect(results.filter((n) => n !== null)).toHaveLength(3);
    expect(await remainingQuestions("student")).toBe(0);
    expect(await remainingQuestions("other")).toBe(3);
    expect(await prisma.event.count()).toBe(3);
  } finally {
    vi.doUnmock("@/lib/db");
    vi.unstubAllEnvs();
    await prisma.$disconnect();
    await rm(dir, { recursive: true, force: true });
  }
}, 20_000);
