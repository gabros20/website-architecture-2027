// Two languages at one address: ?lang=, then the remembered choice, then English.
import { expect } from "@playwright/test";
import { en } from "../../src/lib/words/en.ts";
import { hu } from "../../src/lib/words/hu.ts";
import { test } from "./api.ts";
import { sentences } from "./english.ts";

test("starts in English, and leaves Hungarian on the server", async ({ page }) => {
  await page.goto("/loans");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page).toHaveTitle("Loans | Print studio desk");
  await expect(page.getByRole("link", { name: "Magyar" })).toHaveAttribute("hreflang", "hu");
  const files = await page.evaluate(() => performance.getEntriesByType("resource").map((file) => file.name));
  expect(files.filter((name) => /\/(words\.)?hu-[^/]*\.js$/.test(name))).toEqual([]);
});

test("switching keeps the filter, the typed text and the login, and is remembered", async ({ page }) => {
  await page.goto("/loans?show=late&q=Ada");
  await page.getByRole("button", { name: "Lend a machine" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Lend it" }).click();
  await expect(page.getByRole("dialog").getByText(en.lend.wrong.tool)).toBeVisible();
  await page.getByRole("dialog").getByLabel("Member").fill("Eve Sato");
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Magyar" }).click();

  await expect(page.locator("html")).toHaveAttribute("lang", "hu");
  await expect(page).toHaveTitle("Kölcsönzések | Nyomdaműhely");
  await expect(page).toHaveURL("/loans?show=late&q=Ada");
  await expect(page.getByRole("searchbox")).toHaveValue("Ada");
  await expect(page.getByRole("row", { name: /Ada Kern/ })).toContainText("Stencilgép");
  await page.getByRole("button", { name: "Gép kölcsönadása" }).click();
  await expect(page.getByRole("dialog").getByLabel("Tag")).toHaveValue("Eve Sato");
  await page.keyboard.press("Escape");

  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kölcsönzések");
  await page.getByRole("link", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Loans");
  await expect(page.getByRole("row", { name: /Ada Kern/ })).toContainText("Stencil duplicator");
});

test("no English sentence on the Hungarian pages", async ({ page }) => {
  const english = sentences(en, hu);
  expect(english.length).toBeGreaterThan(20);
  for (const [path, heading] of [
    ["/loans?lang=hu", "Kölcsönzések"],
    ["/loans?q=nobody", "Kölcsönzések"],
    ["/tools", "Gépek"],
    ["/login", "Bejelentkezés"],
    ["/no-such-page", "Ezen a polcon nincs semmi"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    const html = await page.evaluate(() => document.documentElement.outerHTML);
    expect(english.filter((sentence) => html.includes(sentence))).toEqual([]);
  }
});

test.describe("signed out", () => {
  test.use({ signedIn: false });

  test("a link with ?lang=hu leads through the login in Hungarian", async ({ page }) => {
    await page.goto("/tools?lang=hu");
    await page.getByLabel("E-mail-cím").fill("desk@example.com");
    await page.getByLabel("Jelszó").fill("wrong");
    await page.getByRole("button", { name: "Bejelentkezés" }).click();
    await expect(page.getByRole("alert")).toHaveText(hu.errors.wrong_login);
    await page.getByRole("link", { name: "English" }).click();
    await expect(page.getByRole("alert")).toHaveText(en.errors.wrong_login);
    await expect(page.getByLabel("Password")).toHaveValue("wrong");
    await page.getByRole("link", { name: "Magyar" }).click();
    await page.getByLabel("Jelszó").fill("studio");
    await page.getByRole("button", { name: "Bejelentkezés" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Gépek");
    await expect(page.getByRole("heading", { name: "Könyvprés" })).toBeVisible();
  });
});
