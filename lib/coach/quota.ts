import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";

const HOUR = 3_600_000;
const REQUEST = "job_coach_requested";

export function coachDay(now: Date) {
  const start = Math.floor((now.getTime() + 8 * HOUR) / (24 * HOUR)) * 24 * HOUR - 8 * HOUR;
  return { gte: new Date(start), lt: new Date(start + 24 * HOUR) };
}

function dailyLimit() {
  const limit = Number(process.env.COACH_DAILY_LIMIT?.trim() || 20);
  return Number.isSafeInteger(limit) && limit >= 0 ? limit : 20;
}

export async function remainingQuestions(userId: string) {
  const used = await prisma.event.count({ where: { userId, name: REQUEST, createdAt: coachDay(new Date()) } });
  return Math.max(0, dailyLimit() - used);
}

// SQLite serializes writes. Check and reserve in one statement, before inference.
export async function reserveQuestion(userId: string) {
  const now = new Date();
  const { gte, lt } = coachDay(now);
  const inserted = await prisma.$executeRaw`
    INSERT INTO "Event" ("id", "userId", "name", "createdAt")
    SELECT ${randomUUID()}, ${userId}, ${REQUEST}, ${now}
    WHERE (
      SELECT COUNT(*) FROM "Event"
      WHERE "userId" = ${userId} AND "name" = ${REQUEST}
        AND "createdAt" >= ${gte} AND "createdAt" < ${lt}
    ) < ${dailyLimit()}
  `;
  return inserted ? remainingQuestions(userId) : null;
}
