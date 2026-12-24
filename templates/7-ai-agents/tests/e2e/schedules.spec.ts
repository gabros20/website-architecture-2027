import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { open, register, signIn, test } from "./person.ts";

test("a proposal waits for a yes, and a plan needs a day to come", async ({ page, person }) => {
  await register(page, person);
  await open(page, "/chat");
  await signIn(page, person);
  await page.getByLabel("Your question").fill("Every Friday, show me how much ink we used");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("I've prepared it.")).toBeVisible();

  await page.goto("/assistant/schedules");
  const ink = page.getByRole("region", { name: "Ink of the week" });
  await expect(ink.getByLabel("Repeat")).toHaveValue("week");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await ink.getByRole("button", { name: "Switch it on" }).click();
  await expect(ink.getByText(/^Next: Friday/)).toBeVisible();
  await ink.getByRole("button", { name: "Pause" }).click();
  await expect(ink.getByText("Paused")).toBeVisible();

  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert")).toHaveText("Give it a name of up to 80 characters.");
  await page.getByLabel("Name").fill("Reminder");
  await page.getByLabel("What should the assistant do?").fill("Remind me to buy ink");
  await page.getByLabel("First day").fill("2020-01-01");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert")).toHaveText("This time is already over. Choose a later one.");
  await page.getByLabel("First day").fill("2099-01-01");
  await page.getByRole("button", { name: "Save" }).click();
  const reminder = page.getByRole("region", { name: "Reminder" });
  await expect(reminder.getByText(/^Next: /)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
