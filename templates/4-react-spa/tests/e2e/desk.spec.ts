import { expect } from "@playwright/test";
import { test } from "./api.ts";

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
  await page.getByLabel("Password").fill("studio");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "No loans here" })).toBeVisible();
  await expect(page.getByText("Ada Kern")).toBeHidden();
});

test("signing out in one tab empties the others", async ({ page, context }) => {
  await page.goto("/loans");
  const other = await context.newPage();
  await other.goto("/loans");
  await expect(other.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(other).toHaveURL(/\/login\?next=/);
});

test("a sign-out that fails says so and keeps the desk open", async ({ page }) => {
  await page.goto("/loans");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.route("**/api/session", (route) => route.abort());
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("alert")).toContainText("There's no connection.");
  await expect(page).toHaveURL("/loans");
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

test.describe("signed out", () => {
  test.use({ signedIn: false });

  test("signs in and lands on the page that was asked for", async ({ page }) => {
    await page.goto("/tools");
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.getByLabel("Email").fill("desk@example.com");
    await page.getByLabel("Password").fill("wrong");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert")).toContainText("don't match");
    await page.getByLabel("Password").fill("studio");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Machines" })).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  test("never sends a visitor to another site after the login", async ({ page }) => {
    // Browsers drop a tab from an address, so the second one is "//evil.example" too.
    for (const next of ["//evil.example", "/\t/evil.example"]) {
      await page.goto(`/login?next=${encodeURIComponent(next)}`);
      await page.getByLabel("Email").fill("desk@example.com");
      await page.getByLabel("Password").fill("studio");
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page).toHaveURL("/loans");
    }
  });
});
