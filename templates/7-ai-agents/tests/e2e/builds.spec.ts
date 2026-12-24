import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { open, register, signIn, test } from "./person.ts";

const fine = async (page: Page) => {
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
};

test("from a sentence in the chat to a pull request", async ({ page, person }) => {
  test.setTimeout(60_000);
  await register(page, person);
  await open(page, "/assistant/builds");
  await signIn(page, person);
  await expect(page.getByRole("heading", { name: "Builds" })).toBeVisible();
  await fine(page);

  // GitHub, which says yes by itself here and sends the person back.
  await page.getByRole("button", { name: "Sign in to GitHub" }).click();
  const check = page.getByLabel("Command that checks it");
  await expect(check).toBeVisible();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert")).toContainText("Write down the command that checks the project.");
  await page.getByLabel("Command that gets it ready").fill("echo ready");
  await check.fill("sh check.sh");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Change something" })).toBeVisible();
  await fine(page);

  await page.goto("/chat");
  await page.getByLabel("Your question").fill("Please build me news for the ink shop");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("I've written down what to build.")).toBeVisible();

  await page.goto("/assistant/builds");
  const build = page.getByRole("region", { name: "News" });
  await expect(build.getByText("Proposed")).toBeVisible();
  await build.getByRole("button", { name: "Start" }).click();
  await expect(build.getByText("Pull request open")).toBeVisible({ timeout: 40_000 });
  await fine(page);
  await expect(build.getByRole("link", { name: "To the pull request" })).toHaveAttribute(
    "href",
    /\/ada\/ink\/pull\/\d+$/,
  );
  await build.getByRole("link", { name: "Look inside: News" }).click();
  await expect(page.locator(".answer")).toContainText("Checked");
  await expect(page.locator(".answer")).toContainText("The pull request is open.");
});

test("a login at GitHub that went wrong says so", async ({ page, person }) => {
  await register(page, person);
  await open(page, "/chat");
  await signIn(page, person);
  await expect(page.getByLabel("Your question")).toBeVisible();
  await page.goto("/api/github?code=x&state=x");
  await expect(page.getByRole("alert")).toHaveText("GitHub didn't let us in. Try again.");
});
