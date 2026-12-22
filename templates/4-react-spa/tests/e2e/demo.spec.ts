// The page that explains the template. Delete this file together with the page.
import { expect, test } from "@playwright/test";
import { en } from "../../src/features/demo/words.en.ts";
import { hu } from "../../src/features/demo/words.hu.ts";
import { en as app } from "../../src/lib/words/en.ts";
import { hu as appHu } from "../../src/lib/words/hu.ts";
import { sentences } from "./english.ts";

test("the same click: one list waits for the server, the other shows it at once", async ({ page }) => {
  await page.goto("/");
  const [asks, shows] = [
    page.getByRole("region", { name: "Ask first", exact: true }),
    page.getByRole("region", { name: "Show first", exact: true }),
  ];
  await page.getByRole("button", { name: /^Slow/ }).click();
  await asks.getByRole("button", { name: "Take back Book press" }).click();
  await expect(shows.getByText("Back", { exact: true })).toBeVisible();
  await expect(asks.getByText("Back", { exact: true })).toBeHidden();
  await expect(asks.getByText("Back", { exact: true })).toBeVisible();
  await expect(asks.locator(".figure")).toHaveText(/^2\.\d s$/);
  await expect(shows.locator(".figure")).toHaveText(/^\d+ ms$/);
});

test("when the server fails the list goes back and says why", async ({ page }) => {
  await page.goto("/");
  const shows = page.getByRole("region", { name: "Show first", exact: true });
  await page.getByLabel("The server fails").check();
  await shows.getByRole("button", { name: "Take back Platen press" }).click();
  await expect(shows.getByText("Back", { exact: true })).toBeVisible();
  await expect(shows).toContainText("The server said no. The list is back as it was.");
  await expect(shows.getByText("Back", { exact: true })).toBeHidden();
});

test("the page reads in Hungarian, and switches back to the same page", async ({ page }) => {
  await page.goto("/?lang=hu");
  await expect(page.locator("html")).toHaveAttribute("lang", "hu");
  await expect(page).toHaveTitle(hu.title);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(hu.brand);
  await expect(page.getByRole("cell", { name: "5,6 KB" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Visszavétel Könyvprés" })).toHaveCount(2);
  const english = [...sentences(en, hu), ...sentences(app, appHu)];
  const html = await page.evaluate(() => document.documentElement.outerHTML);
  expect(english.filter((sentence) => html.includes(sentence))).toEqual([]);

  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL("/");
  await expect(page).toHaveTitle(en.title);
  await expect(page.getByRole("button", { name: "Take back Book press" })).toHaveCount(2);
});
