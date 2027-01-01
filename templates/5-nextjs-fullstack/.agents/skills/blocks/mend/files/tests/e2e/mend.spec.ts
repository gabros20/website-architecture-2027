import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { open, register, signIn, test } from "./person.ts";
import { signInAsStaff } from "./staff.ts";

test("staff see what got stuck, have it tried again, and let it go", async ({ page }, { project }) => {
  test.slow();
  await open(page, "/sign-in?next=/stuck");
  await signInAsStaff(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Stuck");
  const card = page.getByRole("article").filter({ hasText: `letter-${project.name}` });
  await expect(card).toContainText("The post office is closed");
  await expect(card).toContainText("given up");
  await card.getByText("What is in it").click();
  await expect(card).toContainText("Dear Ada");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.waitForLoadState("networkidle");

  // Nobody can know whether the letter went out, so it asks.
  const button = (name: string) => card.getByRole("button", { name });
  await button("Try again").click();
  await expect(button("Go back")).toBeFocused();
  await button("Try again").click();
  await expect(card).toContainText("Next try:");
  await expect(card).not.toContainText("given up");

  await button("Let it go").click();
  await button("Let it go").click();
  await expect(card).toHaveCount(0);
});

test("for everybody else there is no such page", async ({ page, person }) => {
  await register(page, person);
  await open(page, "/sign-in?next=/stuck");
  await signIn(page, person);
  await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
});
