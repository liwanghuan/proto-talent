import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { encrypt, decrypt } from "@/lib/privacy/crypto";
import { prisma } from "@/lib/db";
import { PageHeader, Card } from "@/components/ui";

const name = "job_application";
const stages = ["Saved", "Applied", "Assessment", "Interview", "Offer", "Rejected"] as const;
const date = z.union([z.literal(""), z.string().date()]);
const schema = z.object({
  company: z.string().trim().min(1).max(100),
  role: z.string().trim().min(1).max(120),
  stage: z.enum(stages),
  applied: date,
  reminder: date,
  notes: z.string().trim().max(600),
  interviewed: z.boolean(),
});
type Job = z.infer<typeof schema>;
function today() {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
}
async function save(form: FormData) {
  "use server";
  const { id: userId } = await requireUser();
  const id = String(form.get("id") || "");
  const result = schema.safeParse({ ...Object.fromEntries(form), interviewed: form.has("interviewed") });
  if (!result.success) redirect("/applications?invalid=1");
  const job = result.data;
  if (job.stage === "Saved") {
    job.applied = "";
    job.interviewed = false;
  } else {
    if (!job.applied) job.applied = today();
    if (job.stage === "Interview") job.interviewed = true;
  }
  const propsJson = JSON.stringify({
    stage: job.stage,
    interviewed: job.interviewed,
    data: encrypt(JSON.stringify(job)),
  });
  if (id) await prisma.event.updateMany({ where: { id, userId, name }, data: { propsJson } });
  else await prisma.event.create({ data: { name, userId, propsJson } });
  revalidatePath("/home");
  revalidatePath("/applications");
  redirect("/applications");
}
async function remove(form: FormData) {
  "use server";
  const { id: userId } = await requireUser();
  await prisma.event.deleteMany({ where: { id: String(form.get("id")), userId, name } });
  revalidatePath("/home");
  revalidatePath("/applications");
}
function JobForm({ job, id }: { job?: Job; id?: string }) {
  const field = "block w-full rounded border p-2";
  return (
    <form action={save} className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
      <input type="hidden" name="id" value={id || ""} />
      <label>
        Company
        <input className={field} name="company" required maxLength={100} defaultValue={job?.company} />
      </label>
      <label>
        Job title
        <input className={field} name="role" required maxLength={120} defaultValue={job?.role} />
      </label>
      <label>
        Stage
        <select className={field} name="stage" defaultValue={job?.stage}>
          {stages.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label>
        Applied on
        <input type="date" className={field} max={today()} name="applied" defaultValue={job?.applied} />
      </label>
      <label>
        Remind me on
        <input type="date" className={field} name="reminder" defaultValue={job?.reminder} />
      </label>
      <label className="self-center">
        <input name="interviewed" type="checkbox" defaultChecked={job?.interviewed} /> Reached interview stage
      </label>
      <label className="sm:col-span-2">
        Notes
        <textarea className={field} maxLength={600} name="notes" defaultValue={job?.notes} />
      </label>
      <button className="rounded-lg bg-brand px-4 py-2 text-white">
        {id ? "Update application" : "Add application"}
      </button>
    </form>
  );
}
export default async function Applications({ searchParams }: { searchParams: Promise<{ invalid?: string }> }) {
  const { id: userId } = await requireUser();
  const rows = await prisma.event.findMany({ where: { userId, name }, orderBy: { createdAt: "desc" } });
  const jobs = rows
    .map((row) => ({ id: row.id, job: schema.parse(JSON.parse(decrypt(JSON.parse(row.propsJson).data))) }))
    .sort((a, b) => (a.job.reminder || "z").localeCompare(b.job.reminder || "z"));
  const applied = jobs.filter((r) => r.job.stage !== "Saved");
  const interviews = applied.filter((r) => r.job.interviewed);
  const offers = applied.filter((r) => r.job.stage === "Offer");
  const pct = (n: number, d: number) => (d ? Math.round((100 * n) / d) + "%" : "—");
  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Private tracker" title="My applications">
        <p>
          Reminders appear here in Singapore time. Entries are saved to your account until removed or your account is
          deleted. No data is sent to AI.
        </p>
      </PageHeader>
      <Card>
        <p className="font-bold">
          {applied.length} applied · {interviews.length} interviews · {offers.length} offers
        </p>
        <p className="text-sm">
          Application to interview {pct(interviews.length, applied.length)} · Interview to offer{" "}
          {pct(offers.filter((r) => r.job.interviewed).length, interviews.length)}
        </p>
      </Card>
      {(await searchParams).invalid && <p role="alert">Check the company, job title and dates.</p>}
      <Card>
        <details open={!jobs.length}>
          <summary className="cursor-pointer font-bold">New opportunity</summary>
          <p className="text-sm">
            Saved roles have no application date. After applying, a blank date defaults to today.
          </p>
          <JobForm />
        </details>
      </Card>
      {jobs.map(({ job, id }) => (
        <Card key={id}>
          <details>
            <summary className="cursor-pointer break-words font-semibold">
              {job.company} · {job.role} · {job.stage}
            </summary>
            <JobForm job={job} id={id} />
            <details className="mt-3 text-sm text-red-700">
              <summary>Remove entry</summary>
              <form action={remove}>
                <input type="hidden" name="id" value={id} />
                <button>Confirm deletion</button>
              </form>
            </details>
          </details>
          {job.applied && <p className="mt-2 text-xs">Applied {job.applied}</p>}
          {job.reminder && (
            <p className="mt-2 rounded bg-amber-50 p-2 text-amber-900">
              {job.reminder <= today() ? "Follow up now" : "Upcoming"} · {job.reminder}
            </p>
          )}
        </Card>
      ))}
    </div>
  );
}
