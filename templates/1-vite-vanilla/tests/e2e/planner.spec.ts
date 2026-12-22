import { expect, test } from "@playwright/test";

test("plans a loan and keeps it after a reload", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add Track saw" }).click();
  await page.getByRole("button", { name: "One day more" }).click();
  await expect(page.locator("[data-show=cost]")).toHaveText("€48");
  await page.reload();
  await expect(page.locator("[data-show=cost]")).toHaveText("€48");
  await page.getByRole("button", { name: "Clear the plan" }).click();
  await expect(page.locator("[data-show=cost]")).toHaveText("€0");
});

test("remembers the theme", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.goto("/tools/track-saw");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the tools are readable and no dead button shows", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Hammer drill" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Add/ })).toHaveCount(0);
  });
});
