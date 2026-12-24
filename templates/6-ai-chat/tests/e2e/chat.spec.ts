import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { alert, open, register, signIn, test, type Person } from "./person.ts";

const question = (page: Page) => page.getByLabel("Your question");
async function ask(page: Page, text: string) {
  await question(page).fill(text);
  await question(page).press("Enter");
}
/** A new person at an address that needs an account. */
async function enter(page: Page, person: Person, path = "/chat") {
  await register(page, person);
  await open(page, path);
  await signIn(page, person);
  await expect(question(page)).toBeVisible();
  await page.waitForLoadState("networkidle");
}
const done = (page: Page) => expect(page.getByRole("status")).toHaveText("The answer is ready.", { timeout: 15_000 });

test("a question gets an answer, and both are still there after a reload", async ({ page, person }) => {
  await enter(page, person);
  await ask(page, "What is ink made of?");
  await expect(page.getByText("You wrote: “What is ink made of?”")).toBeVisible();
  await done(page);
  // What was written in Markdown is shown as elements.
  await expect(page.getByRole("listitem").filter({ hasText: "ANTHROPIC_KEY" }).last()).toBeVisible();
  const list = page.getByRole("navigation", { name: "Your conversations" });
  if (!(await list.isVisible())) await page.getByText("Your conversations").click(); // folded on a phone
  await expect(list).toContainText("What is ink made of?");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.reload();
  await expect(page.getByText("You wrote: “What is ink made of?”")).toBeVisible();
  await ask(page, "And paper?");
  await expect(page.getByText("You wrote: “And paper?”")).toBeVisible();
  await done(page);

  await open(page, "/usage");
  await expect(page.getByRole("cell", { name: "scripted" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a reload in the middle goes on with the same answer", async ({ page, person }) => {
  await enter(page, person);
  await ask(page, "Tell me something long");
  await expect(page.getByText("You wrote:")).toBeVisible();
  await page.reload();
  await done(page);
  await expect(page.getByText("counts against your limits")).toHaveCount(1);
  await expect(page.getByText("You wrote:")).toHaveCount(1);
});

test("stop ends the answer and keeps what is there", async ({ page, person }) => {
  await enter(page, person);
  await ask(page, "Tell me something long");
  await expect(page.getByText("You wrote:")).toBeVisible();
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByText("You stopped this answer.")).toBeVisible();
  await expect(page.getByText("counts against your limits")).toHaveCount(0);
  await expect(question(page)).toBeEnabled();
});

test("somebody else sees nothing of a conversation and can't write into it", async ({ page, person, browser }) => {
  await enter(page, person);
  await ask(page, "My secret plan");
  await done(page);
  const address = page.url();
  const other = await (await browser.newContext()).newPage();
  await enter(other, { ...person, email: `other-${person.email}` }, address);
  await expect(other.getByRole("heading", { name: "What would you like to know?" })).toBeVisible();
  await expect(other.getByText("My secret plan")).toHaveCount(0);
  await ask(other, "Let me in");
  await expect(alert(other)).toContainText("doesn't exist");
  await expect(question(other)).toHaveValue("Let me in");
});
