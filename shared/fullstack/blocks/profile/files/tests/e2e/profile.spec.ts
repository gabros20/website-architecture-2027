import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { linkFor, open, register, signIn, signUp, test } from "./person.ts";

test("a name is corrected on the account page", async ({ page, person }) => {
  await open(page, "/account");
  await signUp(page, person);
  const name = page.getByLabel("Name", { exact: true });
  await name.fill(" ");
  await page.getByRole("button", { name: "Save the name" }).click();
  await expect(name).toBeFocused();
  await name.fill("Ada Lind");
  await page.getByRole("button", { name: "Save the name" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await expect(page.getByRole("definition").first()).toHaveText("Ada Lind");
  await expect(name).toHaveValue("Ada Lind");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("an address moves after both mailboxes agreed", async ({ page, person }) => {
  await open(page, "/account");
  await signUp(page, person);
  const next = { ...person, email: `${crypto.randomUUID()}@example.com` };
  await page.getByLabel("New email address").fill(next.email);
  await page.getByRole("button", { name: "Change the address" }).click();
  await expect(page.getByText("We've sent a mail to your current address.")).toBeVisible();
  await open(page, await linkFor(page, person, 2));
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Go on" }).click();
  await expect(page.getByRole("heading", { name: "Now look into the new mailbox" })).toBeVisible();
  await open(page, "/account");
  await expect(page.getByText(person.email)).toBeVisible();
  await open(page, await linkFor(page, next));
  await page.getByRole("button", { name: "Confirm my address" }).click();
  await expect(page.getByRole("heading", { name: "That's it" })).toBeVisible();
  await open(page, "/account");
  await expect(page.getByText(next.email)).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
  await open(page, "/sign-in?next=/account");
  await signIn(page, next);
  await expect(page.getByText(next.email)).toBeVisible();
});

test("an address that somebody else has gets no mail, and the page doesn't tell", async ({
  page,
  person,
  stranger,
}) => {
  await register(stranger.page, stranger.person);
  await open(page, "/account");
  await signUp(page, person);
  await page.getByLabel("New email address").fill(stranger.person.email);
  await page.getByRole("button", { name: "Change the address" }).click();
  await expect(page.getByText("We've sent a mail to your current address.")).toBeVisible();
  await linkFor(stranger.page, stranger.person, 1);
  await linkFor(page, person, 1);
});
