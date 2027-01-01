import { exec } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { type AddressInfo, createServer } from "node:net";
import { promisify } from "node:util";
import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { alert, linkFor, open, register, signIn, signUp, test } from "./person.ts";

test("somebody new confirms their address and sees their own account", async ({ page, person }) => {
  test.slow(); // a long way through many pages
  await page.goto("/account");
  await expect(page).toHaveURL("/sign-in?next=%2Faccount");
  await open(page, "/sign-in");
  await page.getByRole("button", { name: "I'm new here" }).click();
  await page.getByLabel("Name").fill(person.name);
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(person.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your mail" })).toBeVisible();

  // Only opening the link confirms nothing: programs that check mail do that too.
  await open(page, await linkFor(page, person));
  await open(page, "/sign-in");
  await signIn(page, person);
  await expect(alert(page)).toContainText("Confirm your address first");
  await open(page, await linkFor(page, person, 2));
  await page.getByRole("button", { name: "Confirm my address" }).click();
  // The link in the page, which comes with the answer. The one in the header is there before.
  await page.getByRole("main").getByRole("link", { name: "Sign in" }).click();
  await signIn(page, person);
  await expect(page.getByRole("heading", { name: "Your account", exact: true })).toBeVisible();
  await expect(page).toHaveURL("/account");
  await expect(page.getByRole("definition").filter({ hasText: person.email })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a field that is wrong has the focus and its error, and a new page has the focus itself", async ({ page }) => {
  await open(page, "/sign-in");
  await page.evaluate(() =>
    addEventListener("focusin", ({ target }) => {
      const error = (target as HTMLElement).getAttribute("aria-describedby");
      document.title = error ? document.getElementById(error)!.textContent : "nothing to read";
    }),
  );
  await page.getByLabel("Email").fill("nobody");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByLabel("Email")).toBeFocused();
  expect(await page.title()).toContain("looks incomplete");
  await page.getByRole("banner").getByRole("link").first().click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("main")).toBeFocused();
});

test("a lost password is replaced with a link that works once", async ({ page, person }) => {
  test.slow();
  await open(page, "/sign-in");
  await signUp(page, person);
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.locator("header").getByRole("link", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill(person.email);
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByRole("heading", { name: "Check your mail" })).toBeVisible();

  const link = await linkFor(page, person, 2);
  const chosen = { ...person, password: "another long password" };
  await open(page, link);
  await page.getByLabel("New password").fill("short");
  await page.getByRole("button", { name: "Save the password" }).click();
  await expect(page.getByText("Use at least 10 characters.")).toBeVisible();
  await page.getByLabel("New password").fill(chosen.password);
  await page.getByRole("button", { name: "Save the password" }).click();
  await page.getByRole("status").getByRole("link", { name: "Sign in" }).click();
  await signIn(page, chosen);
  await expect(page.getByRole("heading", { name: "Your account", exact: true })).toBeVisible();

  await open(page, link);
  await page.getByLabel("New password").fill("a third long password");
  await page.getByRole("button", { name: "Save the password" }).click();
  await expect(alert(page)).toContainText("has been used or is too old");
});

test("somebody changes their password, then deletes their account", async ({ page, person }) => {
  await open(page, "/sign-in");
  await signUp(page, person);
  await expect(page.getByRole("heading", { name: "Your account", exact: true })).toBeVisible();
  await page.getByLabel("Current password").fill(person.password);
  await page.getByLabel("New password").fill("another long password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("status")).toContainText("Your password is changed");

  await page.getByLabel("Your password").fill(person.password);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(alert(page)).toContainText("That password isn't right");
  await page.getByLabel("Your password").fill("another long password");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.locator("header").getByRole("link", { name: "Sign in" })).toBeVisible();
});

test("signing out ends the session on the server too", async ({ page, person, browser, baseURL }) => {
  await open(page, "/sign-in");
  await signUp(page, person);
  await expect(page.getByRole("heading", { name: "Your account", exact: true })).toBeVisible();
  const cookies = await page.context().cookies();
  expect(cookies.every((cookie) => cookie.httpOnly && cookie.sameSite === "Lax")).toBe(true);
  // A click before the scripts run would be lost, and at a shared computer the account would stay open.
  const storageState = await page.context().storageState();
  const early = await (await browser.newContext({ baseURL, storageState, javaScriptEnabled: false })).newPage();
  await early.goto("/account");
  await expect(early.getByRole("button", { name: "Sign out" })).toBeDisabled();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await page.context().addCookies(cookies);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/sign-in\?next=/);
});

test("signing out in one tab empties the others", async ({ page, person, context }) => {
  await open(page, "/sign-in");
  await signUp(page, person);
  await expect(page.getByRole("heading", { name: "Your account", exact: true })).toBeVisible();
  const other = await context.newPage();
  await open(other, "/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(other).toHaveURL(/\/sign-in\?next=/);
  await expect(other.getByRole("button", { name: "Sign out" })).toBeHidden();
});

test("a sign-out that fails says so and keeps the person signed in", async ({ page, person }) => {
  await open(page, "/sign-in");
  await signUp(page, person);
  await expect(page.getByRole("heading", { name: "Your account", exact: true })).toBeVisible();
  await page.route("**/api/auth/sign-out", (route) => route.abort());
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(alert(page)).toContainText("no connection");
  await expect(page).toHaveURL("/account");
  await page.unroute("**/api/auth/sign-out");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(alert(page)).toBeHidden();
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
  await expect(alert(page)).toContainText("Too many tries");
});

test("without its settings the built server stops, and names what is missing", async () => {
  // As on a server where somebody forgot them, and NODE_ENV too. The secret of development is public.
  const { scripts } = JSON.parse(await readFile("package.json", "utf8")) as { scripts: { start: string } };
  // A port that is free right now. Next.js reads 0 as 3000, so the server can't look for one itself.
  const free = createServer().listen(0);
  await once(free, "listening");
  const port = String((free.address() as AddressInfo).port);
  await new Promise((done) => free.close(done));
  const env = { PATH: process.env.PATH, PORT: port } as unknown as NodeJS.ProcessEnv;
  const said = await promisify(exec)(scripts.start, { env, timeout: 15_000 }).then(
    () => "it ran",
    (error: { killed: boolean; stderr: string }) => (error.killed ? "it went on" : error.stderr),
  );
  expect(said).toContain("BETTER_AUTH_SECRET");
});

test("the server protects itself", async ({ request, page, person }) => {
  const home = await request.get("/");
  const policy = home.headers()["content-security-policy"];
  expect(policy).toMatch(/script-src 'self' 'nonce-[^']+'/);
  expect(policy).not.toBe((await request.get("/")).headers()["content-security-policy"]);
  expect(home.headers()["x-content-type-options"]).toBe("nosniff");
  // Files are answered before our code runs, so they get theirs in another place.
  for (const file of ["/icon.svg", /(?:src|href)="(\/[^"]+\.js)"/.exec(await home.text())![1]!]) {
    const headers = (await request.get(file)).headers();
    expect([file, headers["x-content-type-options"]]).toEqual([file, "nosniff"]);
    expect(headers["strict-transport-security"]).toContain("max-age=");
  }
  // Every page can carry a name in its header, so no cache may keep one. Files and the sitemap may be kept.
  expect(home.headers()["cache-control"]).toBe("private, no-store");
  expect((await request.get("/sitemap.xml")).headers()["cache-control"]).toBe("public, max-age=3600");
  expect((await request.get("/api/health")).status()).toBe(200);
  expect((await request.get("/no-such-page")).status()).toBe(404);
  expect((await request.get("/tools/no-such-tool")).status()).toBe(404); // example
  expect((await request.get("/api/auth/no-such-call")).status()).toBe(404);

  // A call to a server function from another site is refused.
  let address = "";
  page.on("request", (r) => {
    if (r.url().includes("_serverFn")) address = r.url();
  });
  await open(page, "/sign-in");
  await signUp(page, person);
  await expect(page.getByRole("heading", { name: "Your account", exact: true })).toBeVisible();
  await page.locator(".brand").click();
  await page.getByRole("link", { name: "Account", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your account", exact: true })).toBeVisible();
  // Every page sends this. Without it the framework can't answer a plain true or null.
  const call = { "x-tsr-serverfn": "true" };
  const foreign = await request.get(address, {
    headers: { ...call, origin: "https://evil.example", "sec-fetch-site": "cross-site" },
  });
  expect(foreign.status()).toBe(403);
  const own = await page.request.get(address, { headers: { ...call, "sec-fetch-site": "same-origin" } });
  expect(own.headers()["cache-control"]).toBe("private, no-store");
  // Safari before 16.4 says only its origin, and behind a proxy that takes care of HTTPS the app itself runs on HTTP.
  const older = await page.request.get(address, {
    headers: { ...call, origin: `https://${new URL(address).host}` },
  });
  expect(older.status()).toBe(200);
});

test("an address of our own is closed to other sites, and open to servers and apps", async ({ request }) => {
  const send = (headers: Record<string, string>) => request.post("/api/health", { headers });
  expect((await send({ "sec-fetch-site": "cross-site" })).status()).toBe(403);
  expect((await send({ "sec-fetch-site": "same-site" })).status()).toBe(403);
  expect((await send({ "sec-fetch-site": "same-origin" })).status()).not.toBe(403);
  expect((await send({})).status()).not.toBe(403);
  expect((await request.get("/api/health", { headers: { "sec-fetch-site": "cross-site" } })).status()).toBe(200);
});

for (const next of ["//evil.example", "/de//evil.example", "/\t/evil.example"])
  test(`a login link to ${JSON.stringify(next)} stays on this site`, async ({ page, person }) => {
    await open(page, `/sign-in?next=${encodeURIComponent(next)}`);
    await register(page, person);
    await signIn(page, person);
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    await expect(page).toHaveURL("/account");
  });
