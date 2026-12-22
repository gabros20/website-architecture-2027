// The page that explains the template. Delete this file together with the page.
import { expect, test } from "@playwright/test";

test("the same click: one list waits for the server, the other shows it at once", async ({ page }) => {
  await page.goto("/");
  const [asks, shows] = [
    page.getByRole("region", { name: "Ask first", exact: true }),
    page.getByRole("region", { name: "Show first", exact: true }),
  ];
  await page.getByRole("button", { name: /^Slow/ }).click();
  await asks.getByRole("button", { name: "Take back Book press" }).click();
  await expect(shows.getByText("Back", { exact: true })).toBeVisible();
  await expect(asks.getByText("Back", { exact: true })).toBeHidden();
  await expect(asks.getByText("Back", { exact: true })).toBeVisible();
  await expect(asks.locator(".figure")).toHaveText(/^2\.\d s$/);
  await expect(shows.locator(".figure")).toHaveText(/^\d+ ms$/);
});

test("when the server fails the list goes back and says why", async ({ page }) => {
  await page.goto("/");
  const shows = page.getByRole("region", { name: "Show first", exact: true });
  await page.getByLabel("The server fails").check();
  await shows.getByRole("button", { name: "Take back Platen press" }).click();
  await expect(shows.getByText("Back", { exact: true })).toBeVisible();
  await expect(shows).toContainText("The server said no. The list is back as it was.");
  await expect(shows.getByText("Back", { exact: true })).toBeHidden();
});
