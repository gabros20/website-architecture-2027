import { expect } from "@playwright/test";
import { open, register, signIn, test } from "./person.ts";

test("an answer sleeps while its command runs, and goes on by itself", async ({ page, person }) => {
  test.setTimeout(60_000);
  await register(page, person);
  await open(page, "/chat");
  await signIn(page, person);
  await page.getByLabel("Your question").fill("Work it out: twelve times forty-five");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.locator(".answer")).toContainText("Command");
  await expect(page.locator(".answer")).toContainText("I've worked it out: 540", { timeout: 40_000 });
});
