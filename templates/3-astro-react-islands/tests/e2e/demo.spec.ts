// The page that explains the template. Delete this file together with the page.
import { expect, test } from "@playwright/test";
import { en, hu } from "../../src/features/demo/words.ts";

test("React arrives when the planner comes into view, and not before", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const meter = page.locator(".meter");
  const loaded = async () => Number.parseFloat(await meter.locator(".figure").innerText());
  await expect(meter).toContainText("React isn’t here yet");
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

test("the explaining page is in Hungarian too, and its meter counts", async ({ page }) => {
  await page.goto("/hu");
  await expect(page.locator("html")).toHaveAttribute("lang", "hu");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(hu.title);
  const english = Object.values(en)
    .flat(2)
    .filter((v) => typeof v === "string" && /^[A-Z].* .*[.?]$/.test(v));
  const text = await page.locator("body").innerText();
  expect(english.filter((v) => text.includes(v as string))).toEqual([]);
  await page.getByRole("button", { name: "Hozzáadás Próbanyomó sajtó" }).scrollIntoViewIfNeeded();
  await expect(page.locator(".meter")).toContainText(/A React \d+ ms-mal azután/);
});
