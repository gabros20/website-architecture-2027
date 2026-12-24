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

test("a person sees what an answer did, how long it took and what it cost", async ({ page, person, stranger }) => {
  test.slow(); // a long way through many pages
  await enter(page, person);
  await send(page, "Ask the team what ink costs");
  await expect(page.getByText("The helpers are back:")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("link", { name: "Steps" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ask the team what ink costs");
  const steps = page.locator(".trace > li");
  await expect(steps).toHaveCount(3);
  await expect(steps.nth(0)).toContainText("tokens read");
  await expect(steps.nth(1)).toContainText("Done");
  await expect(steps.nth(1).getByRole("link")).toHaveCount(2);
  await fine(page);
  await page.screenshot({
    path: `${process.env.SHOTS ?? test.info().outputDir}/trace-${test.info().project.name}.png`,
  });
  const address = new URL(page.url()).pathname;

  await steps.nth(1).getByRole("link", { name: "Red ink" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Red ink");
  await page.getByRole("link", { name: "All answers" }).click();
  // The helpers have no line of their own.
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody tr")).toContainText("Done");
  await fine(page);
  await page.screenshot({ path: `${process.env.SHOTS ?? test.info().outputDir}/runs-${test.info().project.name}.png` });

  await page.goto(`/hu${address}`); // hungarian
  await expect(page.locator(".trace > li").first()).toContainText("tokent olvasott"); // hungarian
  await fine(page); // hungarian

  await enter(stranger.page, stranger.person);
  await expect(stranger.page.getByLabel("Your question")).toBeVisible();
  await stranger.page.goto(address);
  await expect(stranger.page.getByRole("heading", { level: 1 })).toHaveText("Nothing here");
});
