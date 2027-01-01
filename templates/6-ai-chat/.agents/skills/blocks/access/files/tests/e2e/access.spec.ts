import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { owner } from "./owner.ts";
import { open, signIn, signUp, test } from "./person.ts";

test("somebody sees what they can use, what is left and why something is gone", async ({ page }) => {
  await open(page, "/sign-in?next=/account");
  await signIn(page, owner);
  await page.getByRole("link", { name: "What you can use" }).click();
  await expect(page.getByText("1,497 pictures left")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Pro" })).toContainText("Until");
  const gone = page.getByText("Paid back");
  await expect(gone).toBeHidden();
  await page.getByText("What is over").click();
  await expect(gone).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("somebody new has nothing yet", async ({ page, person }) => {
  await open(page, "/mine");
  await signUp(page, person);
  await expect(page.getByText("Nothing yet.")).toBeVisible();
});
