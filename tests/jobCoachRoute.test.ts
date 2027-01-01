import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/diagnosis/[id]/coach/route";
import { jobCoachTask } from "@/lib/llm/prompts/jobCoach";

const { currentUser, ownedDiagnosis, hasConsent, runTask } = vi.hoisted(() => ({
  currentUser: vi.fn(),
  ownedDiagnosis: vi.fn(),
  hasConsent: vi.fn(),
  runTask: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ currentUser, ownedDiagnosis, hasConsent }));
const reserveQuestion = vi.hoisted(() => vi.fn());
vi.mock("@/lib/coach/quota", () => ({ reserveQuestion }));
vi.mock("@/lib/db", () => ({
  prisma: {
    plan: { findFirst: async () => null },
    interviewSession: { findFirst: async () => null },
  },
}));
vi.mock("@/lib/privacy/crypto", () => ({ decrypt: () => "Sample resume" }));
vi.mock("@/lib/llm/client", () => ({ runTask }));
vi.mock("@/lib/events", () => ({ track: vi.fn() }));

function postQuestion() {
  const request = new Request("http://localhost/api/diagnosis/d1/coach", {
    method: "POST",
    body: JSON.stringify({
      message: "Contact me at test@example.com",
      history: [
        { role: "user", content: "Phone +65 9123 4567" },
        { role: "assistant", content: "Profile https://github.com/example" },
      ],
    }),
  });
  return POST(request, { params: Promise.resolve({ id: "d1" }) });
}

describe("job coach access and AI input", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reserveQuestion.mockResolvedValue(19);
    currentUser.mockResolvedValue({ id: "student", role: "student" });
    hasConsent.mockResolvedValue(true);
    ownedDiagnosis.mockResolvedValue({
      id: "d1",
      userId: "student",
      readinessScore: 54,
      gapsJson: "[]",
      recommendationsJson: "[]",
      skillAssessmentsJson: "[]",
      rewriteJson: null,
      targetJob: { roleKey: "backend_engineer", jdText: "Backend engineer", weeklyHours: 6, parsedJson: "{}" },
      resume: { rawText: "encrypted" },
    });
    runTask.mockResolvedValue({ data: { reply: "Let's practise.", suggested_questions: [] } });
  });

  it("redacts the question and both chat roles before passing them to the AI task", async () => {
    expect((await postQuestion()).status).toBe(200);
    expect(runTask).toHaveBeenCalledWith(
      jobCoachTask,
      expect.objectContaining({
        context: expect.objectContaining({ weeklyHours: 6, interviewFeedback: null }),
        question: "Contact me at [email removed]",
        history: [
          { role: "user", content: "Phone [phone removed]" },
          { role: "assistant", content: "Profile [profile link removed]" },
        ],
      }),
      { userId: "student", diagnosisId: "d1" },
    );
  });

  it("rejects an exhausted daily allowance before calling the model", async () => {
    reserveQuestion.mockResolvedValue(null);
    expect((await postQuestion()).status).toBe(429);
    expect(runTask).not.toHaveBeenCalled();
  });

  it("returns 404 even when an admin can view someone else's diagnosis", async () => {
    currentUser.mockResolvedValue({ id: "admin", role: "admin" });
    expect((await postQuestion()).status).toBe(404);
    expect(runTask).not.toHaveBeenCalled();
  });

  it("requires current consent before forwarding messages", async () => {
    hasConsent.mockResolvedValue(false);
    expect((await postQuestion()).status).toBe(403);
    expect(runTask).not.toHaveBeenCalled();
  });
});
