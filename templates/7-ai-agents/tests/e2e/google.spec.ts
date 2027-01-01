// Signing in with Google, up to Google's door. What happens with its answer is tested in auth-options.test.ts.
import { expect } from "@playwright/test";
import { alert, open, test } from "./person.ts";

test("the Google button leaves for Google, which knows the way back, and then the other tabs hear of it", async ({
  page,
  context,
  baseURL,
}) => {
  const other = await context.newPage();
  await open(other, "/");
  await other.evaluate(() => Object.assign(window, { old: true }));
  const isOld = () => other.evaluate(() => "old" in window).catch(() => true);
  await page.route("https://accounts.google.com/**", (route) => route.fulfill({ body: "Google" }));
  await open(page, "/sign-in?next=%2Faccount");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page).toHaveURL(/^https:\/\/accounts\.google\.com\//);
  const { searchParams } = new URL(page.url());
  expect(searchParams.get("redirect_uri")).toBe(`${baseURL}/api/auth/callback/google`);
  expect(searchParams.get("client_id")).toBe("test");
  // Somebody else may be signed in now. What the other tab shows belongs to the person before.
  expect(await isOld()).toBe(true);
  await open(page, "/");
  await expect.poll(isOld).toBe(false);
});

test("whoever comes back from Google without an account reads why, and nothing from the address", async ({ page }) => {
  await open(page, "/sign-in?next=%2Faccount&error=account_not_linked");
  await expect(alert(page)).toContainText("This email already has an account");
  await open(page, "/sign-in?error=Call+0800+to+unlock");
  await expect(alert(page)).toHaveText("That didn't work. Try again in a moment.");
});

test("a made-up answer of Google opens nothing", async ({ page }) => {
  await page.goto("/api/auth/callback/google?code=made-up&state=made-up");
  await expect(page).toHaveURL(/\/sign-in\?error=/);
  await expect(alert(page)).toBeVisible();
});
