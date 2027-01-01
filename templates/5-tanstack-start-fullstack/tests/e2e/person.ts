// The people of the browser tests.
import { expect, test as base, type Page } from "@playwright/test";

export interface Person {
  name: string;
  email: string;
  password: string;
}

const part = () => 1 + Math.floor(Math.random() * 250);
const address = () => ({ "x-forwarded-for": `10.${part()}.${part()}.${part()}` });
const someone = (name: string): Person => ({
  name,
  email: `${crypto.randomUUID()}@example.com`,
  password: "correct horse battery",
});

/**
 * Every test is its own person, and always on its own address, so tests can run at the same time and the login limit stays on.
 * `stranger` is a second one in a browser of their own, for what somebody else must not see.
 */
export const test = base.extend<{ person: Person; stranger: { page: Page; person: Person } }>({
  context: async ({ context }, use) => {
    await context.setExtraHTTPHeaders(address());
    await use(context);
  },
  person: async ({}, use) => use(someone("Ada Kern")),
  stranger: async ({ browser }, use) => {
    const context = await browser.newContext({ extraHTTPHeaders: address() });
    await use({ page: await context.newPage(), person: someone("Bob Lang") });
    await context.close();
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
  // By number: for "localhost" Playwright waits five seconds for ::1 before it tries this one.
  box.hostname = "127.0.0.1";
  box.port = String(Number(box.port) + 10);
  let mails: string[] = [];
  await expect
    .poll(async () => {
      // On a busy computer one question can stay without an answer, and it would use up the whole time.
      const answer = await page.request.get(`${box.origin}/${email}`, { timeout: 1000 }).catch(() => null);
      if (answer) mails = (await answer.json()) as string[];
      return mails.length;
    })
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
