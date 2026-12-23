// The people of the browser tests.
import { expect, test as base, type Page } from "@playwright/test";

export interface Person {
  name: string;
  email: string;
  password: string;
}

const part = () => 1 + Math.floor(Math.random() * 250);

/** Every test is its own person on its own address, so tests can run at the same time and the login limit stays on. */
export const test = base.extend<{ person: Person }>({
  person: async ({ context }, use) => {
    const id = crypto.randomUUID();
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `10.${part()}.${part()}.${part()}` });
    await use({ name: "Ada Kern", email: `${id}@example.com`, password: "correct horse battery" });
  },
});

/** Clicks before React has started are lost, so wait until it has. */
export async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

const site = () => test.info().project.use.baseURL!;

/** The link in the newest of `count` mails to somebody. `bun run preview` keeps them at the port ten higher. */
export async function linkFor(page: Page, { email }: Person, count = 1) {
  const box = new URL(site());
  box.port = String(Number(box.port) + 10);
  let mails: string[] = [];
  await expect
    .poll(async () => (mails = (await (await page.request.get(`${box.origin}/${email}`)).json()) as string[]).length)
    .toBe(count);
  return /https?:\S+/.exec(mails.at(-1)!)![0];
}

export async function signIn(page: Page, person: Person) {
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(person.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Makes an account without its pages. One test goes the whole way. */
export async function register(page: Page, person: Person) {
  const headers = { origin: site() };
  expect((await page.request.post("/api/auth/sign-up/email", { data: person, headers })).status()).toBe(200);
  const { search } = new URL(await linkFor(page, person));
  expect((await page.request.get(`/api/auth/verify-email${search}`)).status()).toBe(200);
}

/** Makes an account and signs in on the page that is open. */
export async function signUp(page: Page, person: Person) {
  await register(page, person);
  await signIn(page, person);
}

/** Our own messages. Next.js keeps an alert of its own on every page, for screen readers. */
export const alert = (page: Page) => page.locator(".notice[role=alert]");
