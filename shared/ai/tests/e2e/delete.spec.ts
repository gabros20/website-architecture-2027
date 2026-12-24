import { expect } from "@playwright/test";
import { open, register, signIn, test } from "./person.ts";

test("a conversation is gone once it is deleted, and stays when that fails", async ({ page, person }) => {
  await register(page, person);
  await open(page, "/chat");
  await signIn(page, person);
  await expect(page.getByLabel("Your question")).toBeVisible();
  await page.getByLabel("Your question").fill("What is ink made of?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("status")).toHaveText("The answer is ready.");
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
  const address = page.url();

  await page.route("**/_serverFn/**", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await page.getByRole("button", { name: "Delete this conversation" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(address);

  await page.unroute("**/_serverFn/**");
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  // A new, empty conversation takes its place.
  await expect(page).not.toHaveURL(address);
  await page.goto(address);
  await expect(page.getByText("You wrote: “What is ink made of?”")).toHaveCount(0);
});
