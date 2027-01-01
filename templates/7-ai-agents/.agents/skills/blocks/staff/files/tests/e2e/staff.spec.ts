import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { alert, open, register, signIn, signUp, test } from "./person.ts";
import { boss, signInAsStaff } from "./staff.ts";

test("staff find somebody, suspend them and let them in again", async ({ page, stranger }) => {
  test.slow();
  const { page: theirs, person: them } = stranger;
  await register(theirs, them);
  await open(theirs, "/sign-in?next=/account");
  await signIn(theirs, them);
  await expect(theirs.getByText(them.email)).toBeVisible();
  await expect(theirs.getByRole("navigation", { name: "For staff" })).toHaveCount(0);

  await open(page, "/sign-in?next=/account");
  await signInAsStaff(page);
  await page.getByRole("navigation", { name: "For staff" }).getByRole("link", { name: "People" }).click();
  await page.getByLabel("Name or email address").fill(them.email.toUpperCase());
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("link", { name: them.name }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(them.name);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Suspend" }).click();
  await expect(page.getByText("Choose a reason.")).toBeVisible();
  await page.getByLabel("Why?").selectOption("Spam");
  await page.getByRole("button", { name: "Suspend" }).click();
  await expect(page.getByText("Suspended: Spam")).toBeVisible();
  await expect(page.getByText(boss.name)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // They are out at once, and the login says why.
  await open(theirs, "/account");
  await expect(theirs).toHaveURL(/sign-in/);
  await signIn(theirs, them);
  await expect(alert(theirs)).toContainText("This account is closed.");

  await page.getByRole("button", { name: "Let them in again" }).click();
  await expect(page.getByText("Let in again")).toBeVisible();
  await signIn(theirs, them);
  await expect(theirs).toHaveURL(/account/);
});

test("for everybody else there are no such pages", async ({ page, person }) => {
  await open(page, "/people");
  await signUp(page, person);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nothing here");
  await open(page, "/people/somebody");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nothing here");
});

test("staff can't suspend each other, and a strange search finds nobody", async ({ page }) => {
  await open(page, "/sign-in?next=/people");
  await signInAsStaff(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("People");
  await open(page, `/people?q=${boss.email}`);
  await page.getByRole("link", { name: boss.name }).click();
  await expect(page.getByText("This person is on the staff.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Suspend" })).toHaveCount(0);
  for (const q of ["%25", "123", "%00", "true"]) {
    await open(page, `/people?q=${q}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("People");
  }
});
