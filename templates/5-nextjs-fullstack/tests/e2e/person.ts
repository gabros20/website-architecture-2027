// The people of the browser tests.
import { test as base, type Page } from "@playwright/test";

export interface Person {
  name: string;
  email: string;
  password: string;
}

const part = () => 1 + Math.floor(Math.random() * 250);

/** Every test is its own person on its own address, so tests can run at the same time and the login limit stays on. */
export const test = base.extend<{ person: Person }>({
  person: async ({ page }, use) => {
    const id = crypto.randomUUID();
    await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${part()}.${part()}.${part()}` });
    await use({ name: "Ada Kern", email: `${id}@example.com`, password: "correct horse battery" });
  },
});

/** Clicks before React has started are lost, so wait until it has. */
export async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

export async function signUp(page: Page, person: Person) {
  await page.getByRole("button", { name: "I'm new here" }).click();
  await page.getByLabel("Name").fill(person.name);
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(person.password);
  await page.getByRole("button", { name: "Create account" }).click();
}

/** Our own messages. Next.js keeps an alert of its own on every page, for screen readers. */
export const alert = (page: Page) => page.locator(".notice[role=alert]");
