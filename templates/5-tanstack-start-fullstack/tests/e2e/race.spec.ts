import { expect, test } from "@playwright/test";

test("fifty people race for one day and the key lets in one", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle"); // clicks before React has started are lost
  await page.getByRole("button", { name: "Let them all click" }).click();
  const results = page.locator(".outcome");
  await expect(results.nth(1)).toHaveText(/^1 of 50 got the machine/);
  await expect(results.nth(0)).not.toHaveText(/^[01] of 50/);
});

test("the race speaks Hungarian under /hu/", async ({ page }) => {
  await page.goto("/hu/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Indulhat az 50 kattintás" }).click();
  await expect(page.locator(".outcome").nth(1)).toHaveText(/^1 ember kapta meg a gépet az 50-ből/);
});
