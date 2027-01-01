import { NextResponse } from "next/server";
import { currentUser, hasConsent, ownedDiagnosis } from "@/lib/auth/session";
import { handleError, jsonError } from "@/lib/http";
import { reserveQuestion } from "@/lib/coach/quota";
import { answerWithJobCoach } from "@/lib/coach/jobCoach";
import { JobCoachRequestSchema } from "@/lib/llm/schemas/jobCoach";

export const maxDuration = 120;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return jsonError("Please log in.", 401);
  const diagnosis = await ownedDiagnosis(id, user);
  if (!diagnosis || diagnosis.userId !== user.id) return jsonError("Not found.", 404);
  if (!(await hasConsent(user.id))) return jsonError("Reload and review the updated consent form to use the coach.", 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Send a valid message.", 400);
  }
  const parsed = JobCoachRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Enter a message under 2,000 characters and include at most 10 previous messages.", 400);
  }

  let remaining: number | null = null;
  try {
    remaining = await reserveQuestion(user.id);
    if (remaining === null) {
      return NextResponse.json({ error: "Daily coach limit reached. Try again after midnight (UTC+8).", remaining: 0 }, { status: 429 });
    }
    const result = await answerWithJobCoach(diagnosis, user.id, parsed.data.message, parsed.data.history);
    return NextResponse.json({ ...result, remaining });
  } catch (err) {
    const failure = handleError(err);
    if (remaining === null) return failure;
    return NextResponse.json({ ...await failure.json(), remaining }, { status: failure.status });
  }
}
