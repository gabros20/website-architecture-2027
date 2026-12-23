// The print studio, the example of this template.
import { expect } from "@playwright/test";
import { en } from "../../src/lib/words/en.ts";
import { hu } from "../../src/lib/words/hu.ts";
import { test } from "./api.ts";
import { sentences } from "./english.ts";

test("lends a machine and takes it back", async ({ page }) => {
  await page.goto("/loans");
  await page.getByRole("button", { name: "Lend a machine" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Lend it" }).click();
  await expect(dialog.getByLabel("Machine")).toBeFocused();
  await dialog.getByLabel("Machine").selectOption("Proof press");
  await dialog.getByLabel("Member").fill("Eve Sato");
  await dialog.getByRole("button", { name: "Lend it" }).click();
  await expect(dialog).toBeHidden();

  const row = page.getByRole("row", { name: /Eve Sato/ });
  await expect(row).toContainText("Out");
  await row.getByRole("button", { name: "Take back" }).click();
  await expect(row).toBeHidden();
});

test("the address keeps the filter and the search", async ({ page }) => {
  await page.goto("/loans");
  await page.getByRole("link", { name: "Late" }).click();
  await expect(page.getByRole("row")).toHaveCount(2);
  await expect(page.getByLabel("Show").locator("[aria-current]")).toHaveText(["Late"]);
  await page.getByRole("searchbox").fill("nobody");
  await expect(page.getByRole("heading", { name: "No loans here" })).toBeVisible();
  await expect(page).toHaveURL("/loans?show=late&q=nobody");
  await page.reload();
  await expect(page.getByRole("searchbox")).toHaveValue("nobody");
});

test("puts a loan back when the server refuses", async ({ page }) => {
  await page.goto("/loans");
  await page.route("**/api/loans/*/return", (route) => route.fulfill({ status: 500, json: { error: "Out of order" } }));
  const row = page.getByRole("row", { name: /Ada Kern/ });
  await row.getByRole("button", { name: "Take back" }).click();
  await expect(page.getByRole("alert")).toContainText("Stencil duplicator is still out. The server couldn't do that.");
  await expect(page.getByRole("alert")).not.toContainText("Out of order");
  await expect(row).toBeVisible();
});

test("two quick returns do not disturb each other, also when one is refused", async ({ page }) => {
  await page.goto("/loans");
  const answer = Promise.withResolvers<void>();
  await page.route("**/api/loans/2/return", async (route) => {
    await answer.promise;
    await route.fulfill({ status: 500, json: { error: "Out of order" } });
  });
  await page.getByRole("button", { name: "Take back Book press" }).click();
  const first = page.waitForResponse("**/api/loans/1/return");
  await page.getByRole("button", { name: "Take back Stencil duplicator" }).click();
  await first;
  // The first answer is here and the second is not. Neither row may come back.
  await page.waitForTimeout(300);
  await expect(page.getByRole("row", { name: /Bo Lind|Ada Kern/ })).toHaveCount(0);
  answer.resolve();
  await expect(page.getByRole("alert")).toHaveText(
    "Book press is still out. The server couldn't do that. Try again in a moment.",
  );
  await expect(page.getByRole("row", { name: /Bo Lind/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Ada Kern/ })).toBeHidden();
});

test("a refusal is still said when the row was the last one on the screen, and each row has its own", async ({
  page,
}) => {
  await page.route("**/api/loans/*/return", (route) => route.fulfill({ status: 500, json: { error: "Out of order" } }));
  await page.goto("/loans?q=ada");
  await page.getByRole("button", { name: "Take back" }).click();
  await expect(page.getByRole("alert")).toContainText("Stencil duplicator is still out.");
  await page.getByRole("searchbox").fill("");
  await page.getByRole("button", { name: "Take back Book press" }).click();
  await expect(page.getByRole("alert")).toHaveCount(2);
});

test("a new loan does not bring back a row that is on its way", async ({ page }) => {
  await page.goto("/loans");
  const answer = Promise.withResolvers<void>();
  await page.route("**/api/loans/2/return", async (route) => {
    await answer.promise;
    await route.fallback();
  });
  await page.getByRole("button", { name: "Take back Book press" }).click();
  await page.getByRole("button", { name: "Lend a machine" }).click();
  await page.getByLabel("Machine", { exact: true }).selectOption("Proof press");
  await page.getByLabel("Member").fill("Eve Sato");
  await page.getByRole("button", { name: "Lend it" }).click();
  await expect(page.getByRole("row", { name: /Eve Sato/ })).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.getByRole("row", { name: /Bo Lind/ })).toBeHidden();
  answer.resolve();
  await expect(page.getByRole("row", { name: /Eve Sato/ })).toBeVisible();
});

test("a session that ends leads to the login, and the next person finds nothing of the last one", async ({ page }) => {
  await page.goto("/loans");
  await expect(page.getByRole("row", { name: /Ada Kern/ })).toBeVisible();
  // The API forgets the session, for example after a night.
  await page.evaluate(() => fetch("/api/session", { method: "DELETE" }));
  await page.getByRole("button", { name: "Take back Book press" }).click();
  await expect(page).toHaveURL("/login?next=%2Floans");

  await page.route("**/api/loans", (route) => route.fulfill({ json: [] }));
  await page.getByLabel("Email").fill("bo@example.com");
  await page.getByLabel("Password").fill("sample");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "No loans here" })).toBeVisible();
  await expect(page.getByText("Ada Kern")).toBeHidden();
});

test("an error on loading can be tried again", async ({ page }) => {
  await page.route("**/api/loans", (route) =>
    route.fulfill({ status: 503, json: { code: "unavailable", error: "Closed for a minute" } }),
  );
  await page.goto("/loans");
  await expect(page.getByText("The server is away for a moment.")).toBeVisible();
  await page.unroute("**/api/loans");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Loans" })).toBeVisible();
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

test("no English sentence of the studio on its Hungarian pages", async ({ page }) => {
  const english = sentences(en, hu);
  expect(english.length).toBeGreaterThan(20);
  for (const [path, heading] of [
    ["/loans?lang=hu", "Kölcsönzések"],
    ["/loans?q=nobody", "Kölcsönzések"],
    ["/tools", "Gépek"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    const html = await page.evaluate(() => document.documentElement.outerHTML);
    expect(english.filter((sentence) => html.includes(sentence))).toEqual([]);
  }
});

test.describe("signed out", () => {
  test.use({ signedIn: false });

  test("the login leads to the page that was asked for, in its language", async ({ page }) => {
    await page.goto("/tools?lang=hu");
    await page.getByLabel("E-mail-cím").fill("ada@example.com");
    await page.getByLabel("Jelszó").fill("wrong");
    await page.getByRole("button", { name: "Bejelentkezés" }).click();
    await expect(page.getByRole("alert")).toHaveText(hu.errors.wrong_login);
    await page.getByRole("link", { name: "English" }).click();
    await expect(page.getByRole("alert")).toHaveText(en.errors.wrong_login);
    await expect(page.getByLabel("Password")).toHaveValue("wrong");
    await page.getByRole("link", { name: "Magyar" }).click();
    await page.getByLabel("Jelszó").fill("sample");
    await page.getByRole("button", { name: "Bejelentkezés" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Gépek");
    await expect(page.getByRole("heading", { name: "Könyvprés" })).toBeVisible();
  });
});
