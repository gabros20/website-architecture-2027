// What people see on a slow connection. home is the page after the login.
import { expect, type Page } from "@playwright/test";
import { home } from "../../src/lib/home.ts";
import { test } from "./api.ts";

/** Holds back every answer until the test lets them go. A fixed time would be over too early on a busy computer. */
async function hold(page: Page) {
  const gate = Promise.withResolvers<void>();
  await page.route("**/api/**", async (route) => {
    await gate.promise;
    await route.fallback();
  });
  return gate.resolve;
}

test("before the first page is ready, the logo and the line at the top are there", async ({ page }) => {
  const go = await hold(page);
  await page.goto(home);
  await expect(page.locator(".mark")).toBeVisible();
  // A browser calls an element visible that is see-through.
  await expect(page.locator(".progress")).toHaveCSS("opacity", "1");
  go();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(page.locator(".progress")).toHaveCount(0);
});

test("a click on a link shows at once that the page is on its way", async ({ page }) => {
  // So low that every page scrolls.
  await page.setViewportSize({ width: 390, height: 300 });
  // Every project has this page, and its link leads into the app.
  await page.goto("/no-such-page");
  const go = await hold(page);
  await page.getByRole("main").getByRole("link").first().click();
  await expect(page.getByRole("progressbar", { name: "Loading" })).toHaveCSS("opacity", "1");
  // What is still there belongs to the old page.
  await expect(page.locator("main")).toHaveCSS("opacity", "0.5");
  go();
  await expect(page).toHaveURL(home);
  await expect(page.locator(".progress")).toHaveCount(0);
  // The focus moves to the content, but the page still starts with its menu.
  await expect(page.locator("main")).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(0);
});
