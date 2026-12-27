import { test, expect } from "@playwright/test";
import { openSampleDiagnosis } from "./sample";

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
  await expect(page.getByText("Skill gaps")).toBeVisible();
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
