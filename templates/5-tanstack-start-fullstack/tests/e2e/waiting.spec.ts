import { expect, type Page } from "@playwright/test";
import { open, register, signIn, test } from "./person.ts";

/** From now on no answer reaches the page, until the test lets them go. A fixed time would be over too early on a busy
 * computer. */
async function hold(page: Page) {
  const gate = Promise.withResolvers<void>();
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() === "fetch") await gate.promise;
    await route.continue().catch(() => {});
  });
  return gate.resolve;
}

test("a click on a link shows at once that the page is on its way", async ({ page }) => {
  await open(page, "/");
  const go = await hold(page);
  await page.getByRole("link", { name: "Sign in", exact: true }).click({ noWaitAfter: true });
  const line = page.getByRole("progressbar", { name: "Loading" });
  // A browser calls an element visible that is see-through.
  await expect(line).toHaveCSS("opacity", "1");
  // What is still there belongs to the old page.
  await expect(page.locator("main")).toHaveCSS("opacity", "0.5");
  go();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(line).toHaveCount(0);
  await expect(page.locator("main")).toHaveCSS("opacity", "1");
});

test("signing in shows that it is working", async ({ page, person }) => {
  await register(page, person);
  await open(page, "/sign-in");
  const go = await hold(page);
  await signIn(page, person);
  await expect(page.getByRole("progressbar", { name: "Loading" })).toHaveCSS("opacity", "1");
  go();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
});
