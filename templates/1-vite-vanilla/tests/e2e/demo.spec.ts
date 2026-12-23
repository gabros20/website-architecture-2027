// The page that explains the template. Delete this file together with the page.
import { expect, test } from "@playwright/test";

test("the page says what this visit weighed", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("[data-show=script]")).toHaveText(/^[1-5]\.\d KB$/);
  await expect(page.locator("[data-show=paint]")).toHaveText(/^\d+ ms$/);
});

test("the Hungarian page writes the weight with a decimal comma", async ({ page }) => {
  await page.goto("/hu");
  await expect(page.locator("[data-show=script]")).toHaveText(/^[1-5],\d KB$/);
});

test("the page shows the code that runs", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".code")).toHaveCount(4);
  await expect(page.getByRole("region", { name: "Keep the thinking apart" })).toContainText("Math.ceil(pages / 4)");
  const colours = await page.locator(".code").evaluateAll((blocks) =>
    ["key", "string", "call", "tag", "value"].map((kind) => {
      const piece = blocks.map((b) => b.querySelector(`.${kind}`)).find(Boolean);
      return piece && getComputedStyle(piece).color;
    }),
  );
  expect(
    new Set([
      ...colours,
      await page
        .locator(".code")
        .first()
        .evaluate((el) => getComputedStyle(el).color),
    ]).size,
  ).toBe(6);
});
