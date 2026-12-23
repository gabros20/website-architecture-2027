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
  await page.getByRole("button", { name: "I'm new here" }).click();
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
  await expect(page.getByRole("alert")).toHaveText("One of these days is taken. Pick others.");

  await page.getByRole("link", { name: "My reservations" }).click();
  const row = page.getByRole("row", { name: /Platen press/ });
  await expect(row.locator("time")).toHaveAttribute("datetime", day);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await row.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Nothing reserved yet" })).toBeVisible();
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

test("signing out in one tab empties the others", async ({ page, person, context }) => {
  await open(page, "/sign-in");
  await signUp(page, person);
  await expect(page.getByRole("heading", { name: "My reservations" })).toBeVisible();
  const other = await context.newPage();
  await open(other, "/my");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(other).toHaveURL(/\/sign-in\?next=/);
  await expect(other.getByRole("button", { name: "Sign out" })).toBeHidden();
});

test("a sign-out that fails says so and keeps the person signed in", async ({ page, person }) => {
  await open(page, "/sign-in");
  await signUp(page, person);
  await expect(page.getByRole("heading", { name: "My reservations" })).toBeVisible();
  await page.route("**/api/auth/sign-out", (route) => route.abort());
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("alert")).toContainText("no connection");
  await expect(page).toHaveURL("/my");
  await page.unroute("**/api/auth/sign-out");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("alert")).toBeHidden();
});

test("a password never ends up in the address, also before the scripts have loaded", async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ baseURL, javaScriptEnabled: false })).newPage();
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Password").fill("correct horse battery");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeDisabled();
  await page.getByLabel("Password").press("Enter");
  await expect(page.getByLabel("Email")).toHaveValue("ada@example.com");
  expect(page.url()).toBe(`${baseURL}/sign-in`);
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
  await expect(page.getByRole("alert")).toContainText("Too many tries");
});

test("the server protects itself", async ({ request, page }) => {
  const home = await request.get("/");
  const policy = home.headers()["content-security-policy"];
  expect(policy).toMatch(/script-src 'self' 'nonce-[^']+'/);
  expect(policy).not.toBe((await request.get("/")).headers()["content-security-policy"]);
  expect(home.headers()["x-content-type-options"]).toBe("nosniff");
  // Every page can carry a name in its header, so no cache may keep one. Files and the sitemap may be kept.
  expect(home.headers()["cache-control"]).toBe("private, no-store");
  expect((await request.get("/sitemap.xml")).headers()["cache-control"]).toBe("public, max-age=3600");
  expect((await request.get("/api/health")).status()).toBe(200);
  expect((await request.get("/no-such-page")).status()).toBe(404);
  expect((await request.get("/tools/no-such-tool")).status()).toBe(404);
  expect((await request.get("/api/auth/no-such-call")).status()).toBe(404);

  // A call to a server function from another site is refused.
  let address = "";
  page.on("request", (r) => {
    if (r.url().includes("_serverFn")) address = r.url();
  });
  await open(page, "/tools");
  await page.getByRole("link", { name: "Proof press" }).click();
  await expect(page.getByRole("heading", { name: "Proof press" })).toBeVisible();
  const foreign = await request.get(address, {
    headers: { origin: "https://evil.example", "sec-fetch-site": "cross-site" },
  });
  expect(foreign.status()).toBe(403);
  const own = await page.request.get(address, { headers: { "sec-fetch-site": "same-origin" } });
  expect(own.headers()["cache-control"]).toBe("private, no-store");
});

test("a Hungarian visitor signs up, comes back in Hungarian, reserves and cancels", async ({ page, person }) => {
  await open(page, "/hu/tools/platen-press");
  await page.getByRole("link", { name: "Lépj be a foglaláshoz" }).click();
  await expect(page).toHaveURL(/\/hu\/sign-in\?next=/);
  await page.getByRole("button", { name: "Még nincs fiókom" }).click();
  await page.getByRole("button", { name: "Fiók létrehozása" }).click();
  await expect(page.getByText("Írd be a neved.")).toBeVisible();
  await page.getByLabel("Név").fill(person.name);
  await page.getByLabel("E-mail-cím").fill(person.email);
  await page.getByLabel("Jelszó").fill(person.password);
  await page.getByRole("button", { name: "Fiók létrehozása" }).click();
  await expect(page).toHaveURL("/hu/tools/platen-press");

  await page.getByLabel("Átvétel napja").fill(someDay());
  await page.getByLabel("Napok száma").fill("1");
  await page.getByRole("button", { name: "Lefoglalás" }).click();
  await expect(page.getByRole("status")).toContainText("Lefoglaltad");
  await page.getByRole("button", { name: "Lefoglalás" }).click();
  await expect(page.getByRole("alert")).toHaveText("A kért napok közül valamelyik már foglalt. Válassz másikat.");

  await page.getByRole("link", { name: "Foglalásaim" }).click();
  await expect(page).toHaveURL("/hu/my");
  const row = page.getByRole("row", { name: /Tégelysajtó/ });
  await row.getByRole("button", { name: "Lemondás" }).click();
  await expect(page.getByRole("heading", { name: "Még semmit sem foglaltál" })).toBeVisible();
  await page.getByRole("button", { name: "Kilépés" }).click();
  await expect(page).toHaveURL("/hu/");
  await page.goto("/hu/my");
  await expect(page).toHaveURL(/\/hu\/sign-in\?next=/);
});

test("the login service's refusals are said in Hungarian", async ({ page, person }) => {
  await open(page, "/hu/sign-in");
  await page.getByLabel("E-mail-cím").fill(person.email);
  await page.getByLabel("Jelszó").fill("not the password");
  await page.getByRole("button", { name: "Belépés" }).click();
  await expect(page.getByRole("alert")).toHaveText("Nem jó az e-mail-cím vagy a jelszó.");
});

for (const next of ["//evil.example", "/hu//evil.example", "/\t/evil.example"])
  test(`a login link to ${JSON.stringify(next)} stays on this site`, async ({ page, person }) => {
    await open(page, `/hu/sign-in?next=${encodeURIComponent(next)}`);
    await page.getByRole("button", { name: "Még nincs fiókom" }).click();
    await page.getByLabel("Név").fill(person.name);
    await page.getByLabel("E-mail-cím").fill(person.email);
    await page.getByLabel("Jelszó").fill(person.password);
    await page.getByRole("button", { name: "Fiók létrehozása" }).click();
    await expect(page.getByRole("button", { name: "Kilépés" })).toBeVisible();
    await expect(page).toHaveURL("/hu/my");
  });

test("a form sent before the scripts have arrived is not lost", async ({ page, person }) => {
  await page.route(/\.js(\?|$)/, async (route) => {
    await new Promise((later) => setTimeout(later, 1500));
    await route.continue();
  });
  await page.goto("/sign-in", { waitUntil: "commit" });
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(person.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("The email or the password isn't right.");
  await expect(page.getByLabel("Email")).toHaveValue(person.email);
  expect(page.url()).not.toContain("password");
});
