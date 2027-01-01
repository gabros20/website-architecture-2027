import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { codeFor } from "../../scripts/code.ts";
import { alert, open, signIn, signUp, test } from "./person.ts";

test("a code is asked after the password, and a spare one works once without the phone", async ({ page, person }) => {
  test.slow();
  await open(page, "/account");
  await signUp(page, person);
  const card = page.locator("section", { has: page.getByRole("heading", { name: "A second step" }) });
  await card.getByLabel("Password").fill("not my password");
  await card.getByRole("button", { name: "Turn it on" }).click();
  await expect(alert(page)).toContainText("That password isn't right.");
  await card.getByLabel("Password").fill(person.password);
  await card.getByRole("button", { name: "Turn it on" }).click();
  await expect(card.getByRole("img", { name: "QR code" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const key = await card.getByText("Or type this key").locator("code").innerText();
  const [spare] = await card.getByRole("listitem").allInnerTexts();
  await card.getByLabel("Six digits").fill("12");
  await card.getByRole("button", { name: "Turn it on" }).click();
  await expect(card.getByText("Type the six digits from the app.")).toBeVisible();
  await card.getByLabel("Six digits").fill(codeFor(key));
  await card.getByRole("button", { name: "Turn it on" }).click();
  await expect(card.getByText("On", { exact: true })).toBeVisible();

  const leave = async () => {
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
    await open(page, "/sign-in?next=/account");
    await signIn(page, person);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your code");
    await page.waitForLoadState("networkidle");
  };
  await leave();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  // The password alone opens nothing yet.
  const other = await page.context().newPage();
  await other.goto("/account");
  await expect(other).toHaveURL(/sign-in/);
  await other.close();
  const code = codeFor(key);
  await page.getByLabel("Six digits").fill(code === "000000" ? "000001" : "000000");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(alert(page)).toContainText("This code isn't right.");
  await page.getByLabel("Six digits").fill(`${code.slice(0, 3)} ${code.slice(3)}`);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/account$/);

  await leave();
  await page.getByRole("button", { name: "I don't have my phone" }).click();
  await page.getByLabel("One of your codes").fill(spare!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.waitForLoadState("networkidle");
  await card.getByLabel("Password").fill(person.password);
  await card.getByRole("button", { name: "Turn it off" }).click();
  await expect(card.getByRole("button", { name: "Turn it on" })).toBeVisible();
});
