import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { getRole } from "@/lib/skills/taxonomy";
import Writer from "./Writer";
export default async function Page({ searchParams }: { searchParams: Promise<{ id: string }> }) {
  const { id } = await searchParams,
    user = await requireUser();
  if (!id) notFound();
  const d = await prisma.diagnosis.findFirst({ where: { id, userId: user.id }, include: { targetJob: true } });
  if (!d) notFound();
  return (
    <>
      <PageHeader title="Application writer" eyebrow={getRole(d.targetJob.roleKey).title} />
      <Writer id={id} />
    </>
  );
}
