import { test, expect } from "@playwright/test";
import { openSampleDiagnosis } from "./sample";
test("the dashboard reflects the latest diagnosis", async ({ page }, info) => {
  await openSampleDiagnosis(page, info.project.name);
  const id = new URL(page.url()).pathname;
  await page.goto("/home");
  const panel = page.getByRole("region", { name: "Personal dashboard" });
  await expect(panel.getByText("Skill coverage")).toBeVisible();
  await expect(panel.getByRole("link", { name: /\/100/ })).toHaveAttribute("href", id);
  await expect(panel.getByText("Create a learning plan →")).toBeVisible();
});
