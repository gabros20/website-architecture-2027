import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { alert, linkFor, open, signUp, test } from "./person.ts";

/** The page of the stand-in, scripts/stripe.ts. */
async function pay(page: Page, email = "") {
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByRole("heading", { name: "Pay" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Pay" }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
}
const isFine = async (page: Page) => expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

test("somebody buys a plan, manages it and withdraws", async ({ page, person }) => {
  test.slow();
  await open(page, "/sign-in?next=/buy/pro");
  await signUp(page, person);
  await expect(page.getByRole("heading", { name: "Pro" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await isFine(page);
  await page.getByLabel("€90 / 1 year").check();
  await pay(page);
  await expect(page.getByText("It's yours")).toBeVisible();
  await isFine(page);
  const thanks = page.url();

  await open(page, "/account");
  await page.getByRole("link", { name: "Your purchases" }).click();
  await expect(page.getByText("Renews on")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await isFine(page);
  await page.getByRole("button", { name: "Cancel, change the card, invoices" }).click();
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL("/purchases");

  await open(page, "/buy/pro");
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(alert(page)).toContainText("You have this already.");

  await open(page, "/purchases");
  await page.getByRole("article").getByRole("link", { name: "Withdraw from the contract" }).click();
  await page.waitForLoadState("networkidle");
  await isFine(page);
  await page.getByRole("button", { name: "Confirm withdrawal" }).click();
  await expect(page.getByText("Write your name.")).toBeVisible();
  await expect(page.getByLabel("Your name")).toBeFocused();
  await expect(alert(page)).toHaveCount(0);
  await page.getByLabel("Your name").fill(person.name);
  await page.getByLabel("Email for the confirmation").fill(person.email);
  await page.getByRole("button", { name: "Confirm withdrawal" }).click();
  await expect(page.getByRole("status")).toContainText("Your money is on its way back");
  await expect(async () => {
    await open(page, "/purchases");
    await expect(page.getByText("Over", { exact: true })).toBeVisible({ timeout: 500 });
  }).toPass();
  await open(page, thanks);
  await expect(page.getByRole("heading", { name: "This purchase has ended" })).toBeVisible();
  await expect(page.getByText("Not paid")).toHaveCount(0);
});

test("without an account the link in the mail opens it", async ({ page, person }) => {
  test.slow();
  await open(page, "/buy/course");
  await pay(page, person.email);
  await expect(page.getByText("We've sent you a mail")).toBeVisible();
  const link = await linkFor(page, person);
  await open(page, link);
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  // The account's own mail is the second one.
  await page.goto("about:blank");
  await page.context().clearCookies();
  await open(page, `/sign-in?next=${encodeURIComponent(new URL(link).pathname)}`);
  const buyer = { ...person, email: `${crypto.randomUUID()}@example.com` };
  await signUp(page, buyer);
  await page.getByRole("button", { name: "Put it into my account" }).click();
  await expect(page.getByRole("status")).toContainText("Done.");
  await page.getByRole("main").getByRole("link", { name: "Your purchases" }).click();
  await expect(page.getByRole("heading", { name: "The course" })).toBeVisible();
  await open(page, link);
  await page.getByRole("button", { name: "Put it into my account" }).click();
  await expect(alert(page)).toContainText("Somebody has used this link already");
});

test("somebody who comes back without paying finds the page as it was", async ({ page }) => {
  await open(page, "/buy/course");
  await page.getByLabel("It's a gift.").check();
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByRole("heading", { name: "Pay" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("button", { name: "Continue to payment" })).toBeEnabled();
});

test("a link brings a code, and a wrong one can be mended before the payment", async ({ page }) => {
  await open(page, "/buy/course");
  await expect(page.getByLabel("Discount code")).toHaveCount(0);
  await open(page, "/buy/course?code=OLD");
  const code = page.getByLabel("Discount code");
  await expect(code).toHaveValue("OLD");
  await isFine(page);
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(alert(page)).toContainText("This code doesn't work");
  await code.fill("welcome");
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByText("WELCOME")).toBeVisible();
});
