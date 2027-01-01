import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";

async function openSampleDiagnosis(page: Page, projectName: string) {
  const email = `e2e-${projectName}-${randomUUID()}@example.com`;
  await page.goto("/login");
  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByPlaceholder("PILOT2026").fill("PILOT2026");
  await page.getByRole("button", { name: "Send magic link" }).click();
  await page.getByTestId("magic-link").click();
  await expect(page).toHaveURL(/\/home/);

  await page.getByRole("link", { name: /get started|start/i }).first().click();
  const consent = page.getByTestId("consent-checkbox");
  const agree = page.getByRole("button", { name: "I agree, continue" });
  // The native checkbox can change before React attaches its consent handler.
  await expect(async () => {
    await consent.uncheck();
    await consent.check();
    await expect(agree).toBeEnabled({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await agree.click();

  await page.getByTestId("fixture-select").selectOption("02-priya-backend.txt");
  await page.locator("#role").selectOption("backend_engineer");
  await page.getByRole("button", { name: "Fill sample JD" }).click();
  await expect(page.locator("#jd")).not.toHaveValue("");
  await page.getByRole("button", { name: "Run my diagnosis" }).click();
  await expect(page).toHaveURL(/\/diagnosis\//, { timeout: 90_000 });
  await expect(page.getByText("Priority gaps")).toBeVisible();
}

test("student completes diagnosis, plan, interview and report", async ({ page }, info) => {
  await openSampleDiagnosis(page, info.project.name);

  await page.getByRole("button", { name: "4 of 5" }).click();
  await page.getByRole("link", { name: /Next: my plan/ }).click();
  await page.getByRole("button", { name: "Generate my plan" }).click();
  await expect(page.getByText("Portfolio project").first()).toBeVisible({ timeout: 60_000 });

  await page.getByRole("link", { name: /Next: mock interview/ }).click();
  await page.getByRole("button", { name: "Start interview" }).click();
  const answer =
    "In my internship I first clarified the requirements with my mentor, then I designed the API endpoints and the database schema, because we needed to prevent double bookings. I wrote unit tests and integration tests, and the result was that the feature shipped on time with no bugs reported in the first month.";
  for (let q = 0; q < 6; q++) {
    await page.getByTestId("answer-box").fill(answer);
    await page.getByRole("button", { name: "Send answer" }).click();
    await expect(page.getByTestId("answer-box")).toHaveValue("", { timeout: 60_000 }).catch(() => {});
  }
  await expect(page.getByText("Interview score")).toBeVisible({ timeout: 60_000 });

  await page.getByRole("link", { name: /Next: full report/ }).click();
  await expect(page.getByText("Skill gaps")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Export PDF" })).toBeVisible();
});

test("student asks the job-search coach a question and follows up in Chinese", async ({ page }, info) => {
  await openSampleDiagnosis(page, info.project.name);

  const heading = page.getByRole("heading", { name: "Job-search coach" });
  await expect(heading).toBeVisible();
  const coach = page.locator("section").filter({ has: heading });
  await expect(coach.getByText(/to our AI service/)).toBeVisible();
  const chatLog = coach.locator('[aria-live="polite"]');
  const coachPath = `/api${new URL(page.url()).pathname}/coach`;

  const draft = coach.getByLabel("Your question");
  const send = coach.getByRole("button", { name: "Ask coach", exact: true });

  async function submitQuestion() {
    const [response] = await Promise.all([
      page.waitForResponse((response) =>
        response.request().method() === "POST" && new URL(response.url()).pathname === coachPath,
      ),
      send.click(),
    ]);
    expect(response.ok(), `Coach request returned HTTP ${response.status()}`).toBe(true);
    const { reply } = await response.json();
    expect(reply).toMatch(/\p{Script=Han}/u);
    return { reply, request: response.request().postDataJSON() };
  }

  const firstQuestion = "针对这个后端岗位，我应该优先补齐哪项技能？";
  await draft.fill(firstQuestion);
  const first = await submitQuestion();
  await expect(chatLog.locator(":scope > div")).toHaveText([firstQuestion, first.reply]);

  const followUp = "能把刚才提到的技能差距拆成一周的练习任务吗？";
  await page.route(coachPath, (route) => route.fulfill({ status: 503, json: { error: "Try again." } }), { times: 1 });
  await draft.fill(followUp);
  await send.click();
  await expect(coach.getByRole("alert")).toHaveText("Try again.");
  await expect(draft).toHaveValue(followUp);
  await expect(chatLog.locator(":scope > div")).toHaveText([firstQuestion, first.reply]);

  const second = await submitQuestion();
  await expect(draft).toHaveValue("");
  await expect(coach.getByRole("alert")).toHaveCount(0);
  expect(second.request).toMatchObject({
    message: followUp,
    history: [
      { role: "user", content: firstQuestion },
      { role: "assistant", content: first.reply },
    ],
  });
  await expect(chatLog.locator(":scope > div")).toHaveText([firstQuestion, first.reply, followUp, second.reply]);
});

test("the visible coach transcript outlives the ten-message AI window", async ({ page }, info) => {
  await openSampleDiagnosis(page, info.project.name);
  const messages = page.locator('section [aria-live="polite"] > div');
  const turns: { role: string; content: string }[] = [];
  await page.route("**/api/diagnosis/*/coach", async (route) => {
    const { message, history } = route.request().postDataJSON();
    expect(history).toEqual(turns.slice(-10));
    const reply = `答复：${message}`;
    turns.push({ role: "user", content: message }, { role: "assistant", content: reply });
    await route.fulfill({ json: { reply, suggested_questions: [] } });
  });
  for (let i = 1; i <= 7; i++) {
    await page.getByLabel("Your question").fill(`问题 ${i}`);
    await page.getByRole("button", { name: "Ask coach", exact: true }).click();
    await expect(messages).toHaveCount(i * 2);
  }
  await expect(messages).toHaveText(turns.map((turn) => turn.content));
});
