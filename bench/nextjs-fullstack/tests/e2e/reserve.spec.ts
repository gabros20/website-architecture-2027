import { AxeBuilder } from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";

const part = () => 1 + Math.floor(Math.random() * 250);

/** Every test is its own person on its own address, so tests can run at the same time and the login limit stays on. */
const test = base.extend<{ person: { name: string; email: string; password: string } }>({
  person: async ({ page }, use) => {
    const id = crypto.randomUUID();
    await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${part()}.${part()}.${part()}` });
    await use({ name: "Ada Kern", email: `${id}@example.com`, password: "correct horse battery" });
  },
});

/** Clicks before React has started are lost, so wait until it has. */
async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

async function signUp(page: Page, person: { name: string; email: string; password: string }) {
  await page.getByRole("button", { name: "I am new here" }).click();
  await page.getByLabel("Name").fill(person.name);
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(person.password);
  await page.getByRole("button", { name: "Create account" }).click();
}

/** A day of its own for each test and browser. */
const someDay = () => new Date(Date.now() + (20 + Math.floor(Math.random() * 330)) * 864e5).toISOString().slice(0, 10);

test("a visitor signs up, reserves, sees it and cancels it", async ({ page, person }) => {
  await open(page, "/tools/platen-press");
  await page.getByRole("link", { name: "Sign in to reserve" }).click();
  await signUp(page, person);
  await expect(page).toHaveURL("/tools/platen-press");

  const day = someDay();
  await page.getByLabel("Collect on").fill(day);
  await page.getByLabel("Days").fill("1");
  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(page.getByRole("status")).toContainText("Reserved");
  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("One of these days is taken. Pick others.");

  await page.getByRole("link", { name: "My reservations" }).click();
  const row = page.getByRole("row", { name: /Platen press/ });
  await expect(row).toContainText(day);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await row.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Nothing reserved" })).toBeVisible();
});

test("signing out ends the session on the server too", async ({ page, person }) => {
  await open(page, "/sign-in");
  await signUp(page, person);
  await expect(page.getByRole("heading", { name: "My reservations" })).toBeVisible();
  const cookies = await page.context().cookies();
  expect(cookies.every((cookie) => cookie.httpOnly && cookie.sameSite === "Lax")).toBe(true);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await page.context().addCookies(cookies);
  await page.goto("/my");
  await expect(page).toHaveURL(/\/sign-in\?next=/);
});

test("guessing a password stops after five tries", async ({ page, person }) => {
  await open(page, "/sign-in");
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill("not the password");
  const button = page.getByRole("button", { name: "Sign in" });
  for (let i = 0; i < 6; i++) {
    const answer = page.waitForResponse("**/api/auth/sign-in/email");
    await button.click();
    expect((await answer).status()).toBe(i < 5 ? 401 : 429);
    await expect(button).toBeEnabled();
  }
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Too many tries");
});

test("the server protects itself", async ({ request, page }) => {
  const home = await request.get("/");
  const policy = home.headers()["content-security-policy"];
  expect(policy).toMatch(/script-src 'self' 'nonce-[^']+'/);
  expect(policy).not.toBe((await request.get("/")).headers()["content-security-policy"]);
  expect(home.headers()["x-content-type-options"]).toBe("nosniff");
  expect((await request.get("/api/health")).status()).toBe(200);
  expect((await request.get("/no-such-page")).status()).toBe(404);
  expect((await request.get("/tools/no-such-tool")).status()).toBe(404);

  await open(page, "/tools");
  await page.getByRole("link", { name: "Proof press" }).click();
  await expect(page.getByRole("heading", { name: "Proof press" })).toBeVisible();
});

test("a call to a server action from another site is refused", async ({ page, person }) => {
  await open(page, "/sign-in?next=/tools/duplicator");
  await signUp(page, person);
  await page.getByLabel("Collect on").fill(someDay());
  const sent = page.waitForRequest((r) => r.method() === "POST" && "next-action" in r.headers());
  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(page.getByRole("status")).toContainText("Reserved");

  // The same call again: from this site it reaches the action, from another site it does not.
  const call = await sent;
  const { "next-action": action, "content-type": type } = await call.allHeaders();
  const again = (headers: object) =>
    page.request.post(call.url(), {
      data: call.postData()!,
      headers: { "next-action": action!, "content-type": type!, accept: "text/x-component", ...headers },
    });
  const own = await again({ origin: new URL(call.url()).origin });
  expect(own.status()).toBe(200);
  expect(await own.text()).toContain("One of these days is taken");
  const foreign = await again({ origin: "https://evil.example", "sec-fetch-site": "cross-site" });
  expect(foreign.status()).toBe(500); // Next.js answers 500 where TanStack Start answers 403
  expect(await foreign.text()).not.toContain("One of these days is taken");
});

test("a sign-out that fails says so, and a password never ends up in the address", async ({ page, person, browser, baseURL }) => {
  await open(page, "/sign-in");
  await signUp(page, person);
  await expect(page.getByRole("heading", { name: "My reservations" })).toBeVisible();
  await page.route("**/api/auth/sign-out", (route) => route.abort());
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("No connection.")).toBeVisible();
  await expect(page).toHaveURL("/my");

  const plain = await (await browser.newContext({ baseURL, javaScriptEnabled: false })).newPage();
  await plain.goto("/sign-in");
  await plain.getByLabel("Email").fill("ada@example.com");
  await plain.getByLabel("Password").fill("correct horse battery");
  await plain.getByRole("button", { name: "Sign in" }).click();
  await plain.waitForLoadState();
  expect(plain.url()).not.toContain("password");
});
