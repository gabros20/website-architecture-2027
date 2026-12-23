// What every page of this site does, whatever is on it.
import { expect, test } from "@playwright/test";
import en from "../../src/words/en.ts";

test("remembers the theme", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: en.theme }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.goto("/hu");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("the browser blocks a script that is not ours", async ({ page }) => {
  await page.goto("/");
  const ran = await page.evaluate(() => {
    const script = document.createElement("script");
    script.textContent = "window.stranger = true";
    document.body.append(script);
    return "stranger" in window;
  });
  expect(ran).toBe(false);
});

test("a page loads only the elements it contains", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", (r) => r.resourceType() === "script" && scripts.push(r.url()));
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(scripts.some((url) => url.includes("site-theme"))).toBe(true);
  expect(scripts.some((url) => url.includes("site-lost"))).toBe(false);
});
