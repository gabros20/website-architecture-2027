import { expect, test } from "@playwright/test";

test("the start page says what a conversation costs", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const cost = page.locator("#cost");
  await expect(cost.getByRole("definition")).toHaveText(["$1.19", "$0.24"]);
  await expect(cost.getByRole("status")).toHaveText("The template saves you 80% here.");
  await cost.getByLabel("Questions in the conversation").fill("30");
  await expect(cost.getByRole("definition")).toHaveText(["$10.25", "$1.05"]);
  await cost.getByLabel("Model").selectOption("Claude Opus 5.6");
  await expect(cost.getByRole("definition")).toHaveText(["$20.50", "$2.09"]);
  await cost.getByLabel("Questions in the conversation").fill("1");
  await cost.getByLabel("It searches your files").uncheck();
  await expect(cost.getByRole("definition")).toHaveText(["$0.012", "$0.014"]);
  await expect(cost.getByRole("status")).toHaveText(/nothing to save yet/);
});

test("the figures at the top are measured in this browser", async ({ page }) => {
  await page.goto("/hu/");
  const figures = page.locator(".figures").getByRole("definition");
  await expect(figures).toHaveText([/^\d+ KB$/, /^\d+ ms$/, /^5%$/, "12"]);
});
