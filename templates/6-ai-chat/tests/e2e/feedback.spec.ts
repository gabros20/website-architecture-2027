import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { open, register, signIn, test } from "./person.ts";

test("an answer can be rated, and what was wrong stays with it", async ({ page, person }) => {
  await register(page, person);
  await open(page, "/chat");
  await signIn(page, person);
  await page.getByLabel("Your question").fill("How much ink is left?");
  await page.getByRole("button", { name: "Send" }).click();
  const good = page.getByRole("button", { name: "Good answer" });
  const bad = page.getByRole("button", { name: "Not right" });
  await good.click();
  await expect(good).toHaveAttribute("aria-pressed", "true");

  await bad.click();
  await expect(good).toHaveAttribute("aria-pressed", "false");
  const reason = page.getByLabel("What was wrong?");
  await expect(reason).toBeFocused();
  // Not behind the box for the next question.
  const top = (await page.locator("form.ask").boundingBox())!.y;
  await expect.poll(async () => (await reason.boundingBox())!.y + 40).toBeLessThan(top);
  await reason.fill("The number is old");
  await page.getByLabel("What would have been right?").fill("Six bottles.");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.locator(".answer").getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Thank you. Saved.")).toBeFocused();

  await page.reload();
  await expect(bad).toHaveAttribute("aria-pressed", "true");
  await bad.click();
  await expect(bad).toHaveAttribute("aria-pressed", "false");
});
