import Link from "next/link";
import { revalidatePath } from "next/cache";
import { brief } from "@/lib/coach/brief";
import { dailyBrief } from "@/lib/llm/prompts/dailyBrief";
import { runTask } from "@/lib/llm/client";
import { reserveTool } from "@/lib/toolBudget";
import { prisma } from "@/lib/db";
import Advice from "./Advice";
export default async function NextStep({ id }: { id: string }) {
  const data = await brief(id);
  if (!data) return null;
  const { next, userId, role } = data;
  const key = "snooze:" + id + ":" + Math.floor((Date.now() + 28800000) / 86400000);
  if (await prisma.event.findFirst({ where: { id: key, userId } })) return null;
  async function hide() {
    "use server";
    const info = await brief(id);
    if (!info) return;
    await prisma.event.upsert({
      where: { id: key },
      create: { userId: info.userId, id: key, name: "brief_snoozed" },
      update: {},
    });
    revalidatePath("/home");
  }
  async function plan() {
    "use server";
    const info = await brief(id);
    if (!info || !(await reserveTool(info.userId, "brief_request"))) return null;
    const { role, hours, skill } = info;
    return (await runTask(dailyBrief, { role, hours, skill, action: info.next.title }, { userId: info.userId }))
      .data.steps;
  }
  return (
    <aside className="mb-5 rounded-xl border border-teal-200 bg-teal-50 p-5">
      <form action={hide}>
        <button className="float-right text-xs underline">Hide for today</button>
      </form>
      <p className="text-xs uppercase text-teal-800">Next step · {role}</p>
      <Link
        className="text-lg font-semibold underline"
        href={"/" + next.path + "/" + id + (next.day ? "?day=" + next.day : "")}
      >
        {next.title}
      </Link>
      <p>{next.why}</p>
      <Advice plan={plan} key={id + next.title} />
    </aside>
  );
}
