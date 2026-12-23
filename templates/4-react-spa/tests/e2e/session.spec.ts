// The login: every project keeps these. home is the page after it.
import { expect } from "@playwright/test";
import { home } from "../../src/lib/home.ts";
import { en } from "../../src/lib/words/en.ts";
import { test } from "./api.ts";

test("signing out in one tab empties the others", async ({ page, context }) => {
  await page.goto(home);
  const other = await context.newPage();
  await other.goto(home);
  await expect(other.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(other).toHaveURL(/\/login\?next=/);
});

test("a sign-out that fails says so and keeps the page open", async ({ page }) => {
  await page.goto(home);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.route("**/api/session", (route) => route.abort());
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("alert")).toContainText("There's no connection.");
  await expect(page).toHaveURL(home);
});

test("a session that ended leads to the login, and back to the same page", async ({ page }) => {
  await page.goto(`${home}?from=mail`);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  // The API forgets the session, for example after a night.
  await page.evaluate(() => fetch("/api/session", { method: "DELETE" }));
  await page.reload();
  await expect(page).toHaveURL(`/login?next=${encodeURIComponent(`${home}?from=mail`)}`);
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Password").fill("sample");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL((url) => url.pathname === home);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
});

test.describe("signed out", () => {
  test.use({ signedIn: false });

  test("a wrong password says so, the right one opens the app", async ({ page }) => {
    await page.goto(home);
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.getByLabel("Email").fill("ada@example.com");
    await page.getByLabel("Password").fill("wrong");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert")).toHaveText(en.errors.wrong_login);
    await page.getByLabel("Password").fill("sample");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(home);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  test("never sends a visitor to another site after the login", async ({ page }) => {
    // Browsers drop a tab from an address, so the second one is "//evil.example" too.
    for (const next of ["//evil.example", "/\t/evil.example"]) {
      await page.goto(`/login?next=${encodeURIComponent(next)}`);
      await page.getByLabel("Email").fill("ada@example.com");
      await page.getByLabel("Password").fill("sample");
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page).toHaveURL(home);
    }
  });
});
