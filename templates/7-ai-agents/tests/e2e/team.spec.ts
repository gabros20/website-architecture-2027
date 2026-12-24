import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { open, register, signIn, test, type Person } from "./person.ts";

const send = async (page: Page, text: string) => {
  await page.getByLabel("Your question").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
};
const fine = async (page: Page) => {
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
};
async function enter(page: Page, person: Person) {
  await register(page, person);
  await open(page, "/chat");
  await signIn(page, person);
}

test("helpers do parts of the work, and one can look into each of them", async ({ page, person }) => {
  test.slow(); // a long way through many pages
  await enter(page, person);
  await send(page, "Ask the team what ink costs");
  const helpers = page.getByRole("region", { name: "Helpers" });
  await expect(helpers.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByText("The helpers are back:")).toBeVisible({ timeout: 20_000 });
  await expect(helpers.getByText("Done", { exact: true })).toHaveCount(2);
  await fine(page);
  await page.reload();
  await expect(helpers.getByText("Done", { exact: true })).toHaveCount(2);
  // Their conversations are not among those of the person.
  await expect(page.locator(".threads nav a").filter({ hasText: "ink" })).toHaveText(["Ask the team what ink costs"]);
  await helpers.getByRole("link", { name: "Look inside: Red ink" }).click();
  await expect(page.locator(".question")).toHaveText("Find out what red ink costs, and say where it stands.");
  await expect(page.locator(".answer")).toContainText("You wrote:");
});

test("a plan begins when the person starts it, and a member gets a task", async ({ page, person }) => {
  test.slow(); // a long way through many pages
  await enter(page, person);
  await send(page, "Make a plan for more ink");
  await expect(page.getByText("I've written a plan.")).toBeVisible();
  await page.goto("/assistant/plans");
  const plan = page.getByRole("region", { name: "A letter to the ink shop" });
  await expect(plan.getByText("Proposed")).toBeVisible();
  await expect(plan.getByText("Not started")).toHaveCount(2);
  await fine(page);
  await plan.getByRole("button", { name: "Start" }).click();
  await expect(plan.getByText("Finished")).toBeVisible({ timeout: 20_000 });
  await expect(plan.getByText("Done", { exact: true })).toHaveCount(2);

  await page.goto("/assistant/team");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert")).toHaveText("Give it a name of up to 40 characters.");
  await page.getByLabel("Name").fill("Mia");
  await page.getByLabel("What it is good at, and when to ask it").fill("Writes letters");
  await page.getByLabel("Email to you").check();
  await fine(page);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("region", { name: "Mia" })).toContainText("Email to you");

  await page.goto("/assistant/plans");
  await page.getByLabel("Name").fill("Thank them");
  await page.getByLabel("What should it do?").fill("Send me an email that says thank you");
  await page.getByLabel("Who").selectOption("Mia");
  await page.getByRole("button", { name: "Start" }).click();
  const task = page.getByRole("region", { name: "Thank them" });
  await expect(task.getByText("Waits for you")).toBeVisible({ timeout: 20_000 });
  await task.getByRole("link", { name: "Look inside: Thank them" }).click();
  await page.getByRole("button", { name: "Yes, do it" }).click();
  await expect(page.getByText("The email is on its way.")).toBeVisible();
});
