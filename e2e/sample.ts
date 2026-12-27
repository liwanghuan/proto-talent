import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";

export async function openSampleDiagnosis(page: Page, projectName: string) {
  const email = `e2e-${projectName}-${randomUUID()}@example.com`;
  await page.goto("/login");
  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByPlaceholder("PILOT2026").fill("PILOT2026");
  await page.getByRole("button", { name: "Send magic link" }).click();
  await page.getByTestId("magic-link").click();
  await expect(page).toHaveURL(/\/home/);

  await page
    .getByRole("link", { name: /get started|start/i })
    .first()
    .click();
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
