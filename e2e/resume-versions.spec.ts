import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { openSampleDiagnosis } from "./sample";
test("a saved version can be edited locally without overwriting the original", async ({ page }, info) => {
  await openSampleDiagnosis(page, info.project.name);
  const previous = new URL(page.url()).pathname.split("/").pop();
  const response = await page.request.post("/api/onboard", {
    multipart: {
      roleKey: "backend_engineer",
      jdText: readFileSync("fixtures/jds/backend_engineer.txt", "utf8").trim(),
      weeklyHours: "10",
      fixture: "01-alex-data.txt",
    },
  });
  expect(response.ok()).toBeTruthy();
  const { diagnosisId } = await response.json();
  await page.goto("/home");
  await page.getByText("Compare versions").first().click();
  await page.waitForURL("**/versions?**");
  await expect(page.getByText(/Readiness ·/)).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole("combobox", { name: "Baseline" })).toHaveValue(previous!);
  await expect(page.getByRole("combobox", { name: "Selected" })).toHaveValue(diagnosisId);
  const editor = page.getByLabel("Revised resume");
  await expect(editor).not.toHaveValue("");
  const original = await editor.inputValue();
  await editor.fill("Test copy");
  await page.getByText("Reset draft").click();
  await expect(editor).toHaveValue(original);
  await expect(page.getByText("Download TXT")).toHaveAttribute("download", "resume.txt");
});
