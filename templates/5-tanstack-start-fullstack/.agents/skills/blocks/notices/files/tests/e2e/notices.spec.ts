import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { open, signIn, signUp, test } from "./person.ts";
import { reader } from "./reader.ts";

test("the bell says how many are new, and the page marks them as read", async ({ page }, info) => {
  await open(page, "/sign-in?next=/account");
  await signIn(page, reader(info.project.name));
  await page.getByRole("link", { name: "Notices 2 new" }).click();
  await expect(page.getByText("Ben answered your question: When?")).toBeVisible();
  await expect(page.getByText("You are invited to the team Roofers.")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByText("New", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Notices", exact: true })).toBeVisible();
});

test("without a login there is no bell, and somebody new has nothing to read", async ({ page, person }) => {
  expect((await page.request.get("/api/notices")).status()).toBe(401);
  await open(page, "/notices");
  await expect(page.getByRole("link", { name: "Notices" })).toHaveCount(0);
  await signUp(page, person);
  await expect(page.getByText("Nothing has happened yet.")).toBeVisible();
});
