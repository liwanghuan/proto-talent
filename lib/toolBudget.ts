import { prisma } from "@/lib/db";
import { randomUUID } from "node:crypto";
// One atomic check and insert on SQLite. Each user has a separate daily budget per tool.
export async function reserveTool(
  userId: string,
  name: "practice_request" | "material_request" | "brief_request",
) {
  const now = new Date();
  const start = new Date(Math.floor((+now + 28800000) / 86400000) * 86400000 - 28800000);
  return Boolean(
    await prisma.$executeRaw`INSERT INTO "Event" ("id","userId","name","createdAt")
 SELECT ${randomUUID()},${userId},${name},${now}
 WHERE (SELECT COUNT(*) FROM "Event" WHERE "userId"=${userId} AND "name"=${name} AND "createdAt">=${start})<10`,
  );
}
