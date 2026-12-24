import { expect, type Page } from "@playwright/test";
import { register, signIn, test } from "./person.ts";

const question = (page: Page) => page.getByLabel("Your question");

test("what somebody types before the page has started stays", async ({ page, person }) => {
  await register(page, person);
  await page.goto("/sign-in");
  await page.waitForLoadState("networkidle");
  await signIn(page, person);
  await page.waitForURL((url) => url.pathname !== "/sign-in");
  // A slow connection: the page is there, and its scripts are not.
  const slow = Promise.withResolvers<void>();
  await page.route("**/assets/*.js", async (route) => {
    await slow.promise;
    await route.continue();
  });
  await page.goto("/chat", { waitUntil: "commit" });
  await question(page).fill("Typed early");
  slow.resolve();
  await expect(page.getByRole("button", { name: "Send" })).toBeEnabled();
  await expect(question(page)).toHaveValue("Typed early");
});

test("words that come before the browser reports the scrolling don't pull a reader back", async ({ page, person }) => {
  await page.addInitScript(() => {
    addEventListener("scroll", (event) => document.title === "late" && event.stopImmediatePropagation(), true);
  });
  await register(page, person);
  await page.goto("/chat");
  await page.waitForLoadState("networkidle");
  await signIn(page, person);
  await page.waitForURL(/\/chat\/./);
  await page.waitForLoadState("networkidle");
  await question(page).fill("A long question, slowly.\n".repeat(80));
  await page.getByRole("button", { name: "Send" }).click();
  const answer = page.locator(".answer").last();
  await expect(answer).toContainText("You wrote");
  const before = await page.evaluate(() => {
    document.title = "late";
    scrollTo({ top: 50, behavior: "instant" });
    return document.querySelector(".answer:last-child")?.textContent?.length ?? 0;
  });
  await expect.poll(async () => (await answer.textContent())!.length).toBeGreaterThan(before + 60);
  expect(await page.evaluate(() => scrollY)).toBe(50);
});

test("an answer that ends before the browser reports the scrolling leaves its reader at the end", async ({
  page,
  person,
}) => {
  await page.addInitScript(() => addEventListener("scroll", (event) => event.stopImmediatePropagation(), true));
  await register(page, person);
  await page.goto("/chat");
  await page.waitForLoadState("networkidle");
  await signIn(page, person);
  await page.waitForURL(/\/chat\/./);
  await page.waitForLoadState("networkidle");
  await question(page).fill("A long question.\n".repeat(80));
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("status")).toHaveText("The answer is ready.");
  // The end of an answer loads the list of conversations again.
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY)).toBeLessThan(160);
});
