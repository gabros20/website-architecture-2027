import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { open, register, signIn, test } from "./person.ts";

async function ask(page: Page, text: string) {
  await page.goto("/chat");
  await page.getByLabel("Your question").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("status")).toHaveText("The answer is ready.");
}
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("the assistant remembers, the person corrects and deletes it", async ({ page, person }) => {
  test.slow(); // a long way through many pages
  await register(page, person);
  await open(page, "/chat");
  await signIn(page, person);
  await expect(page.getByLabel("Your question")).toBeVisible();
  await ask(page, "Remember that I write with blue ink");
  await expect(page.getByText("I'll remember that.")).toBeVisible();

  await page.getByRole("link", { name: "Assistant" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Memory");
  await expect(page.getByText("I write with blue ink", { exact: true })).toBeVisible();
  await expect(page.getByText("You wrote: “I write with blue ink”")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await fits(page);

  await page.getByRole("button", { name: "Change" }).click();
  const field = page.getByLabel("One sentence about you").first();
  await expect(field).toBeFocused();
  await field.fill("I write with green ink");
  await field.press("Enter");
  await expect(page.getByText("You wrote this down yourself.")).toBeVisible();
  await page.getByLabel("One sentence about you").fill("I live in Budapest");
  await page.getByRole("button", { name: "Remember it" }).click();
  await expect(page.getByText("I live in Budapest")).toBeVisible();
  await expect(page.getByLabel("One sentence about you")).toHaveValue("");

  await ask(page, "What do you know about me?");
  const answer = page.locator(".answer");
  await expect(answer.getByRole("listitem")).toHaveText(["I live in Budapest", "I write with green ink"]);
  await expect(answer.getByText("From memory")).toBeVisible();

  await page.goto("/assistant/memory");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("One sentence about you").fill("Half a sen");
  await page.getByRole("button", { name: "Delete" }).first().click();
  await expect(page.getByText("I live in Budapest")).toBeHidden();
  // What is typed stays, and the page goes on from its top: the button that was pressed is gone.
  await expect(page.getByLabel("One sentence about you")).toHaveValue("Half a sen");
  await expect(page.getByRole("main")).toBeFocused();
  await ask(page, "What do you know about me?");
  await expect(answer.getByRole("listitem")).toHaveText(["I write with green ink"]);

  // What was wrong with an answer can stay for next time.
  await answer.getByRole("button", { name: "Not right" }).click();
  await page.getByLabel("What was wrong?").fill("Lists should have numbers");
  await page.getByLabel("Remember this for next time").check();
  await answer.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Thank you. Saved.")).toBeVisible();
  await page.goto("/assistant/memory");
  await expect(page.getByText("Lists should have numbers")).toBeVisible();

  // A conversation takes along what was learned from it.
  await ask(page, "Remember that I have a cat");
  const gone = page.url();
  await page.getByRole("button", { name: "Delete this conversation" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).not.toHaveURL(gone); // It leaves when the conversation is gone.
  await page.goto("/assistant/memory");
  await expect(page.getByText("I write with green ink")).toBeVisible();
  await expect(page.getByText("I have a cat")).toBeHidden();
});
