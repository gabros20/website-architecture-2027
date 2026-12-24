import { expect, test } from "@playwright/test";

test("the start page shows what happens when the server dies", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const ours = page.getByRole("region", { name: "This template", exact: true });
  const loop = page.getByRole("region", { name: "A loop inside the request", exact: true });
  await expect(ours.getByRole("definition")).toHaveText(["1", "3"]);
  await expect(loop.getByRole("definition")).toHaveText(["2", "3"]);
  await expect(ours).toContainText("Tells you it can't be sure about the order");
  await page.getByLabel("While it looks up the price").check();
  await expect(ours.getByRole("definition")).toHaveText(["1", "3"]);
  await expect(loop.getByRole("definition")).toHaveText(["1", "4"]);
  await page.getByLabel("Not at all").check();
  await expect(page.getByText("The server dies", { exact: true }).and(page.locator("li"))).toHaveCount(0);
});

test("the figures at the top are real", async ({ page }) => {
  await page.goto("/hu/");
  const figures = page.locator(".figures").getByRole("definition");
  await expect(figures).toHaveText([/^\d+ KB$/, /^\d+ ms$/, "30 s", /^\d+ ms$/]);
});
