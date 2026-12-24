import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { open, signUp, test } from "./person.ts";

test("an answer is read aloud by a service, without its code and its steps", async ({ page, person }) => {
  await open(page, "/sign-in?next=/chat");
  await signUp(page, person);
  await page.getByLabel("Your question").fill("How long does ink dry?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("status")).toHaveText("The answer is ready.", { timeout: 15_000 });

  const read: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/speech")) read.push((request.postDataJSON() as { text: string }).text);
  });
  const aloud = page.getByRole("button", { name: "Read aloud" });
  await aloud.click();
  const quiet = page.getByRole("button", { name: "Stop reading" });
  await expect(quiet).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  // It ends by itself.
  await expect(aloud).toBeVisible({ timeout: 10_000 });
  const text = read.join(" ");
  expect(text).toMatch(/^You wrote: “How long does ink dry\?”/);
  expect(text).toContain("counts against your limits");
  expect(text).not.toMatch(/Copy|Search|Read aloud/);
  expect(Math.max(...read.map((piece) => piece.length))).toBeLessThanOrEqual(600);

  // Heard again, it costs nothing.
  const before = read.length;
  await aloud.click();
  await quiet.click();
  await expect(aloud).toBeVisible();
  expect(read.length).toBe(before);

  await page.route("**/api/speech", (route) => route.fulfill({ status: 429, json: { code: "limit" } }));
  await page.reload();
  await aloud.click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(aloud).toBeVisible();
});

test("only somebody with an account can have something read", async ({ page }) => {
  expect((await page.request.post("/api/speech", { data: { text: "x" } })).status()).toBe(401);
});
