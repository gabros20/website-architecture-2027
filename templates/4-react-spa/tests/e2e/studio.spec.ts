// The print studio, the example of this template.
import { expect } from "@playwright/test";
import { en } from "../../src/words/en.ts";
import { hu } from "../../src/words/hu.ts";
import { test } from "./api.ts";
import { sentences } from "./english.ts";

test("lends a machine and takes it back", async ({ page }) => {
  await page.goto("/loans");
  await page.getByRole("button", { name: "Lend a machine" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Lend it" }).click();
  await expect(dialog.getByLabel("Machine")).toBeFocused();
  // Closed with an error, it opens without one.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Lend a machine" }).click();
  await expect(dialog.locator("[aria-invalid]")).toHaveCount(0);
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
  await page.getByRole("searchbox").fill("body");
  // The cursor stays where somebody types, also in the middle.
  await page.getByRole("searchbox").press("Home");
  await page.keyboard.type("no");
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

test("a session that ended leads to the login after a long pause too", async ({ page }) => {
  await page.clock.install();
  await page.goto("/loans");
  await expect(page.getByRole("row", { name: /Ada Kern/ })).toBeVisible();
  // Nothing looks at who is signed in while a page is open, so Query forgets it after five minutes.
  await page.clock.runFor("06:00");
  await page.evaluate(() => fetch("/api/session", { method: "DELETE" }));
  await page.getByRole("button", { name: "Take back Book press" }).click();
  await expect(page).toHaveURL("/login?next=%2Floans");
});

test("without a connection a change says so, and doesn't happen later by itself", async ({ page, context }) => {
  let sent = 0;
  let isOffline = false;
  await page.route("**/api/loans", (route) => {
    if (route.request().method() === "POST") sent++;
    // The stand-in API answers in the test and not over the network, so it has to be cut off by hand.
    return isOffline ? route.abort("internetdisconnected") : route.fallback();
  });
  await page.goto("/loans");
  await page.getByRole("button", { name: "Lend a machine" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Machine").selectOption("Proof press");
  await dialog.getByLabel("Member").fill("Eve Sato");
  isOffline = true;
  await context.setOffline(true);
  await dialog.getByRole("button", { name: "Lend it" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(en.errors.offline);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  const before = sent;
  isOffline = false;
  await context.setOffline(false);
  await page.waitForTimeout(500);
  expect(sent).toBe(before);
  await expect(page.getByRole("row", { name: /Eve Sato/ })).toHaveCount(0);
});

test("a machine that somebody else took leaves the list, and no other takes its place", async ({ page }) => {
  await page.goto("/loans");
  await page.getByRole("button", { name: "Lend a machine" }).click();
  const dialog = page.getByRole("dialog");
  const machine = dialog.getByLabel("Machine");
  await machine.selectOption("Proof press");
  await dialog.getByLabel("Member").fill("Eve Sato");
  await page.evaluate(() =>
    fetch("/api/loans", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tool: "cylinder-press", member: "Finn Ode", days: 2 }),
    }),
  );
  await dialog.getByRole("button", { name: "Lend it" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(en.errors.tool_taken);
  await expect(machine.getByRole("option", { name: "Proof press" })).toHaveCount(0);
  await expect(machine).toHaveValue("");
  await expect(dialog.getByLabel("Member")).toHaveValue("Eve Sato");
});

test("a field that the API refuses is marked, with the words for it", async ({ page }) => {
  await page.goto("/loans");
  await page.route("**/api/loans", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 422, json: { code: "invalid", fields: { member: "member" } } })
      : route.fallback(),
  );
  await page.getByRole("button", { name: "Lend a machine" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Machine").selectOption("Proof press");
  await dialog.getByLabel("Member").fill("Eve Sato");
  await dialog.getByRole("button", { name: "Lend it" }).click();
  await expect(dialog.getByLabel("Member")).toBeFocused();
  await expect(dialog.getByLabel("Member")).toHaveAttribute("aria-invalid", "true");
  await expect(dialog.getByText(en.lend.wrong.member)).toBeVisible();
});

test("an error on loading can be tried again", async ({ page }) => {
  await page.route("**/api/loans", (route) =>
    route.fulfill({ status: 503, json: { code: "unavailable", error: "Closed for a minute" } }),
  );
  await page.goto("/loans");
  await expect(page.getByText("The server is away for a moment.")).toBeVisible();
  // The menu stays, so this is a part of the page and not a second one.
  await expect(page.getByRole("main")).toHaveCount(1);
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
