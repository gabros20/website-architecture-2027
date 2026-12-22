import { test as base, expect } from "@playwright/test";
import { createApi, freshData } from "../../mock/api.ts";

/** Every test gets its own API with its own data, so tests can run at the same time and in any order. */
const test = base.extend<{ signedIn: boolean; api: void }>({
  signedIn: [true, { option: true }],
  api: [
    async ({ page, signedIn }, use) => {
      const handle = createApi({ data: freshData(signedIn) });
      await page.route("**/api/**", async (route) => {
        const request = route.request();
        const answer = await handle(new Request(request.url(), { method: request.method(), body: request.postData() }));
        await route.fulfill({ status: answer.status, contentType: "application/json", body: await answer.text() });
      });
      await use();
    },
    { auto: true },
  ],
});

test("lends a machine and takes it back", async ({ page }) => {
  await page.goto("/loans");
  await page.getByRole("button", { name: "Lend a machine" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Lend it" }).click();
  await expect(dialog.getByLabel("Machine")).toBeFocused();
  await dialog.getByLabel("Machine").selectOption("Proof press");
  await dialog.getByLabel("Member").fill("Eve Sato");
  await dialog.getByRole("button", { name: "Lend it" }).click();
  await expect(dialog).toBeHidden();

  const row = page.getByRole("row", { name: /Eve Sato/ });
  await expect(row).toContainText("Out");
  await row.getByRole("button", { name: "Take back" }).click();
  await expect(row).toBeHidden();
});

test("the address keeps the filter and the search", async ({ page }) => {
  await page.goto("/loans");
  await page.getByRole("link", { name: "Late" }).click();
  await expect(page.getByRole("row")).toHaveCount(2);
  await expect(page.getByLabel("Show").locator("[aria-current]")).toHaveText(["Late"]);
  await page.getByRole("searchbox").fill("nobody");
  await expect(page.getByRole("heading", { name: "No loans here" })).toBeVisible();
  await expect(page).toHaveURL("/loans?show=late&q=nobody");
  await page.reload();
  await expect(page.getByRole("searchbox")).toHaveValue("nobody");
});

test("puts a loan back when the server refuses", async ({ page }) => {
  await page.goto("/loans");
  await page.route("**/api/loans/*/return", (route) => route.fulfill({ status: 500, json: { error: "Out of order" } }));
  const row = page.getByRole("row", { name: /Ada Kern/ });
  await row.getByRole("button", { name: "Take back" }).click();
  await expect(page.getByRole("alert")).toContainText("Out of order");
  await expect(row).toBeVisible();
});

test("two quick returns do not disturb each other, also when one is refused", async ({ page }) => {
  await page.goto("/loans");
  const answer = Promise.withResolvers<void>();
  await page.route("**/api/loans/2/return", async (route) => {
    await answer.promise;
    await route.fulfill({ status: 500, json: { error: "Out of order" } });
  });
  await page.getByRole("button", { name: "Take back Book press" }).click();
  const first = page.waitForResponse("**/api/loans/1/return");
  await page.getByRole("button", { name: "Take back Stencil duplicator" }).click();
  await first;
  // The first answer is here and the second is not. Neither row may come back.
  await page.waitForTimeout(300);
  await expect(page.getByRole("row", { name: /Bo Lind|Ada Kern/ })).toHaveCount(0);
  answer.resolve();
  await expect(page.getByRole("alert")).toHaveText("Book press is still out. Out of order");
  await expect(page.getByRole("row", { name: /Bo Lind/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Ada Kern/ })).toBeHidden();
});

test("an error on loading can be tried again", async ({ page }) => {
  await page.route("**/api/loans", (route) => route.fulfill({ status: 503, json: { error: "Closed for a minute" } }));
  await page.goto("/loans");
  await expect(page.getByText("Closed for a minute")).toBeVisible();
  await page.unroute("**/api/loans");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Loans" })).toBeVisible();
});

test.describe("signed out", () => {
  test.use({ signedIn: false });

  test("signs in and lands on the page that was asked for", async ({ page }) => {
    await page.goto("/tools");
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.getByLabel("Email").fill("desk@example.com");
    await page.getByLabel("Password").fill("wrong");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert")).toContainText("do not match");
    await page.getByLabel("Password").fill("studio");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Machines" })).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  test("never sends a visitor to another site after the login", async ({ page }) => {
    await page.goto("/login?next=//evil.example");
    await page.getByLabel("Email").fill("desk@example.com");
    await page.getByLabel("Password").fill("studio");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/loans");
  });
});
