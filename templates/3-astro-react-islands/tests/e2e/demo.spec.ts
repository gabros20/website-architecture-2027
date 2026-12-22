// The page that explains the template. Delete this file together with the page.
import { expect, test } from "@playwright/test";

test("React arrives when the planner comes into view, and not before", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const meter = page.locator(".meter");
  const loaded = async () => Number.parseFloat(await meter.locator(".figure").innerText());
  await expect(meter).toContainText("React is not here yet");
  expect(await loaded()).toBeLessThan(5);
  await page.getByRole("button", { name: "Add Proof press" }).scrollIntoViewIfNeeded();
  await expect(meter).toContainText(/React arrived \d+ ms after/);
  await expect.poll(loaded).toBeGreaterThan(40);
});

test("the marks show which parts are React", async ({ page }) => {
  await page.goto("/");
  const button = page.getByRole("button", { name: "Add Proof press" });
  await expect(button).toHaveCSS("outline-style", "none");
  await page.getByLabel("Show me which parts are React").check();
  await expect(button).toHaveCSS("outline-style", "solid");
});
