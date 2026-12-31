import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { decrypt } from "@/lib/privacy/crypto";
import { profiles } from "@/lib/skills/explore";
import Compare from "./Compare";
export default async function Page({ searchParams }: { searchParams: Promise<{ id: string }> }) {
  const { id } = await searchParams,
    user = await requireUser();
  if (!id) notFound();
  const row = await prisma.diagnosis.findFirst({
    where: { id, userId: user.id },
    include: { resume: true, targetJob: true },
  });
  if (!row) notFound();
  return <Compare rows={profiles(decrypt(row.resume.rawText))} hours={row.targetJob.weeklyHours} />;
}
