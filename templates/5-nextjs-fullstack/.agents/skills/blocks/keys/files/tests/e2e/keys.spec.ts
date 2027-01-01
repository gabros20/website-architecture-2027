import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { open, signUp, test } from "./person.ts";

test("somebody makes a key, sees it once and deletes it", async ({ page, person }) => {
  await open(page, "/keys");
  await signUp(page, person);
  await expect(page.getByText("You have no keys.")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Make the key" }).click();
  await expect(page.getByText("Write what the key is for.")).toBeVisible();
  await expect(page.getByText("Choose how long the key works.")).toBeVisible();
  await page.getByLabel("What is it for?").fill("Nightly report");
  await page.getByLabel("What may it do?").selectOption("Read only");
  await page.getByLabel("How long does it work?").selectOption("30 days");
  await page.getByRole("button", { name: "Make the key" }).click();
  await expect(page.getByLabel("Your new key")).toHaveValue(/^site_[\w-]{43}$/);
  const key = page.getByRole("main").getByRole("listitem");
  await expect(key).toContainText("never used");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await open(page, "/keys");
  await expect(key).toContainText("Nightly report");
  await expect(page.getByLabel("Your new key")).toHaveCount(0);
  await page.getByRole("button", { name: "Delete Nightly report" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("You have no keys.")).toBeVisible();
});

test("the account page leads to the keys", async ({ page, person }) => {
  await open(page, "/account");
  await signUp(page, person);
  await page.getByRole("link", { name: "API keys" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("API keys");
});
