// Two languages at one address: ?lang=, then the remembered choice, then English.
import { expect } from "@playwright/test";
import { home } from "../../src/lib/home.ts";
import { en } from "../../src/lib/words/en.ts";
import { hu } from "../../src/lib/words/hu.ts";
import { test } from "./api.ts";
import { sentences } from "./english.ts";

test("starts in English, and leaves Hungarian on the server", async ({ page }) => {
  await page.goto(home);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("link", { name: "Magyar" })).toHaveAttribute("hreflang", "hu");
  const files = await page.evaluate(() => performance.getEntriesByType("resource").map((file) => file.name));
  expect(files.filter((name) => /\/(words\.)?hu-[^/]*\.js$/.test(name))).toEqual([]);
});

test("switching keeps the address and the login, and is remembered", async ({ page }) => {
  await page.goto(home);
  await page.getByRole("link", { name: "Magyar" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "hu");
  await expect(page).toHaveTitle(new RegExp(hu.title));
  await expect(page).toHaveURL(home);
  await page.reload();
  await expect(page.getByRole("button", { name: hu.signOut })).toBeVisible();
  await page.getByRole("link", { name: "English" }).click();
  await expect(page.getByRole("button", { name: en.signOut })).toBeVisible();
});

test("no English sentence on the Hungarian pages", async ({ page }) => {
  const english = sentences(en, hu);
  expect(english.length).toBeGreaterThan(10);
  for (const [path, heading] of [
    ["/login?lang=hu", hu.login.title],
    ["/no-such-page", hu.missing.title],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    const html = await page.evaluate(() => document.documentElement.outerHTML);
    expect(english.filter((sentence) => html.includes(sentence))).toEqual([]);
  }
});

test.describe("signed out", () => {
  test.use({ signedIn: false });

  test("a link with ?lang=hu opens the login in Hungarian, and a switch keeps what was typed", async ({ page }) => {
    await page.goto(`${home}?lang=hu`);
    await page.getByLabel(hu.login.email).fill("ada@example.com");
    await page.getByLabel(hu.login.password).fill("wrong");
    await page.getByRole("button", { name: hu.login.title }).click();
    await expect(page.getByRole("alert")).toHaveText(hu.errors.wrong_login);
    await page.getByRole("link", { name: "English" }).click();
    await expect(page.getByRole("alert")).toHaveText(en.errors.wrong_login);
    await expect(page.getByLabel(en.login.password)).toHaveValue("wrong");
  });
});
