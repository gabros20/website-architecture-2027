import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { alert, linkFor, open, signUp, test } from "./person.ts";

/**
 * Day number `n` of this browser. All of them share one database, so every browser and every repeat gets five weeks of
 * its own, and each call in this file a number of its own. A random day is taken once in a while.
 */
function someDay(n: 0 | 1 | 2 | 3 | 4) {
  const { config, project, repeatEachIndex } = test.info();
  const browser = config.projects.findIndex((p) => p.name === project.name) + repeatEachIndex * config.projects.length;
  return new Date(Date.now() + (20 + ((browser * 35 + n * 7) % 330)) * 864e5).toISOString().slice(0, 10);
}

test("a visitor signs up, reserves, sees it and cancels it", async ({ page, person }) => {
  await open(page, "/tools/platen-press");
  await page.getByRole("link", { name: "Sign in to reserve" }).click();
  await signUp(page, person);
  await expect(page).toHaveURL("/tools/platen-press");

  const day = someDay(0);
  await page.getByLabel("Collect on").fill(day);
  await page.getByLabel("Days").fill("1");
  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(page.getByRole("status")).toContainText("Reserved");
  // The form is empty again, so a second click reserves nothing.
  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(page.getByLabel("Collect on")).toBeFocused();
  await expect(page.getByRole("status")).toHaveCount(0);
  await page.getByLabel("Collect on").fill(day);
  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(alert(page)).toHaveText("One of these days is taken. Pick others.");

  await page.getByRole("link", { name: "My reservations" }).click();
  const row = page.getByRole("row", { name: /Platen press/ });
  await expect(row.locator("time")).toHaveAttribute("datetime", day);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await row.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Nothing reserved yet" })).toBeVisible();
});

test("a tab from before the last deployment gets the page again", async ({ page, person }) => {
  await open(page, "/sign-in?next=/tools/platen-press");
  await signUp(page, person);
  await expect(page).toHaveURL("/tools/platen-press");
  await page.waitForLoadState("networkidle");
  // What a server answers to the name of an action from another build.
  await page.route("**/tools/platen-press", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 404, headers: { "x-nextjs-action-not-found": "1" }, body: "Server action not found." })
      : route.fallback(),
  );
  await page.getByLabel("Collect on").fill(someDay(2));
  const again = page.waitForRequest((request) => request.isNavigationRequest());
  await page.getByRole("button", { name: "Reserve" }).click();
  await again;
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("another site can't call an action, and nobody can without an account", async ({ page, person, baseURL }) => {
  // Watch one real call to learn its address and its id, which anybody can do.
  await open(page, "/sign-in?next=/tools/platen-press");
  await signUp(page, person);
  await expect(page).toHaveURL("/tools/platen-press");
  await page.waitForLoadState("networkidle");
  const call = page.waitForRequest((r) => r.method() === "POST" && "next-action" in r.headers());
  await page.getByLabel("Collect on").fill(someDay(1));
  await page.getByRole("button", { name: "Reserve" }).click();
  const id = (await (await call).allHeaders())["next-action"]!;
  await expect(page.getByRole("status")).toContainText("Reserved");

  const send = (headers: Record<string, string>, data: string) =>
    page.request.post("/tools/platen-press", {
      headers: { "next-action": id, "content-type": "text/plain;charset=UTF-8", ...headers },
      data,
    });
  const wanted = JSON.stringify([{ toolId: "platen-press", from: someDay(2), days: "1" }]);
  const own = { origin: baseURL!, "sec-fetch-site": "same-origin" };
  expect((await send({ origin: "https://evil.example", "sec-fetch-site": "cross-site" }, wanted)).status()).toBe(403);
  // An old browser sends no Sec-Fetch-Site. Then Next.js compares the origin with the host.
  expect((await send({ origin: "https://evil.example" }, wanted)).status()).toBe(500);
  // Somebody who goes around the form gets a code, never the reason.
  expect(await (await send(own, JSON.stringify([{ toolId: { evil: 1 } }]))).text()).toContain('"failed"');
  await page.context().clearCookies();
  expect(await (await send(own, wanted)).text()).toContain('"signInFirst"');
});

test("a booking shows up on pages that were loaded before it", async ({ page, person }) => {
  await open(page, "/sign-in?next=/my");
  await signUp(page, person);
  await expect(page.getByRole("heading", { name: "Nothing reserved yet" })).toBeVisible();
  await page.getByRole("link", { name: "See the machines" }).click();
  await page.getByRole("link", { name: "Guillotine" }).click();
  await page.getByLabel("Collect on").fill(someDay(3));
  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(page.getByRole("status")).toContainText("Reserved");
  await page.getByRole("link", { name: "My reservations" }).click();
  await expect(page.getByRole("row", { name: /Guillotine/ })).toBeVisible();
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
  await expect(page.getByRole("heading", { name: "Nézd meg a leveleidet" })).toBeVisible();
  await open(page, await linkFor(page, person));
  await page.getByRole("button", { name: "Megerősítem a címem" }).click();
  await page.getByRole("status").getByRole("link", { name: "Belépés" }).click();
  await page.getByLabel("E-mail-cím").fill(person.email);
  await page.getByLabel("Jelszó").fill(person.password);
  await page.getByRole("button", { name: "Belépés" }).click();
  await expect(page).toHaveURL("/hu/tools/platen-press");

  await page.getByLabel("Átvétel napja").fill(someDay(4));
  await page.getByLabel("Napok száma").fill("1");
  await page.getByRole("button", { name: "Lefoglalás" }).click();
  await expect(page.getByRole("status")).toContainText("Lefoglaltad");
  await page.getByLabel("Átvétel napja").fill(someDay(1));
  await page.getByRole("button", { name: "Lefoglalás" }).click();
  await expect(alert(page)).toHaveText("A kért napok közül valamelyik már foglalt. Válassz másikat.");

  await page.getByRole("link", { name: "Foglalásaim" }).click();
  await expect(page).toHaveURL("/hu/my");
  const row = page.getByRole("row", { name: /Tégelysajtó/ });
  // Nobody has to swipe for the button.
  expect(await page.getByRole("region").evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
  await row.getByRole("button", { name: "Lemondás" }).click();
  await expect(page.getByRole("heading", { name: "Még semmit sem foglaltál" })).toBeVisible();
  await page.getByRole("button", { name: "Kilépés" }).click();
  await expect(page).toHaveURL("/hu");
  await page.goto("/hu/my");
  await expect(page).toHaveURL(/\/hu\/sign-in\?next=/);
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
  await expect(alert(page)).toHaveText("The email or the password isn't right.");
  await expect(page.getByLabel("Email")).toHaveValue(person.email);
  expect(page.url()).not.toContain("password");
});

test("an account stays while its person has a machine, and takes bookings ahead along", async ({ page, person }) => {
  const { config, project, repeatEachIndex } = test.info();
  const browser = config.projects.findIndex((p) => p.name === project.name) + repeatEachIndex * config.projects.length;
  // A machine that is out today, one for each browser.
  const machine = ["cylinder-press", "screen-table", "duplicator", "guillotine"][browser % 4]!;
  const today = new Date().toLocaleDateString("sv", { timeZone: "Europe/Berlin" });
  const reserve = async (id: string, day: string) => {
    await open(page, `/tools/${id}`);
    await page.getByLabel("Collect on").fill(day);
    await page.getByLabel("Days").fill("1");
    await page.getByRole("button", { name: "Reserve" }).click();
    await expect(page.getByRole("status")).toContainText("Reserved");
  };
  const leave = page.getByRole("button", { name: "Delete my account" });

  await open(page, "/sign-in");
  await signUp(page, person);
  await expect(page.getByRole("heading", { name: "Your account", exact: true })).toBeVisible();
  await reserve("book-press", someDay(4));
  await open(page, "/account");
  await expect(page.getByText("This also cancels your booking.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Booked in another tab, so this page doesn't know yet. The server does.
  const other = await page.context().newPage();
  await open(other, "/account");
  await reserve(machine, today);
  await other.getByLabel("Your password").fill(person.password);
  await other.getByRole("button", { name: "Delete my account" }).click();
  await expect(alert(other)).toHaveText(/You still have one of our machines/);
  await other.close();

  await open(page, "/account");
  await expect(page.getByText(/You have one of our machines\. Its last day is/)).toBeVisible();
  await expect(leave).toBeHidden();
  await open(page, "/my");
  await expect(page.getByRole("row", { name: /You have it/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel" })).toHaveCount(1);
});

test("somebody with a booking ahead deletes their account, and the day is free again", async ({ page, person }) => {
  const day = someDay(4);
  await open(page, "/sign-in?next=/tools/duplicator");
  await signUp(page, person);
  await expect(page).toHaveURL("/tools/duplicator");
  await page.waitForLoadState("networkidle");
  const reserve = async () => {
    await page.getByLabel("Collect on").fill(day);
    await page.getByLabel("Days").fill("1");
    await page.getByRole("button", { name: "Reserve" }).click();
    await expect(page.getByRole("status")).toContainText("Reserved");
  };
  await reserve();
  await open(page, "/account");
  await page.getByLabel("Your password").fill(person.password);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL("/");

  const next = { ...person, email: `next-${person.email}` };
  await open(page, "/sign-in?next=/tools/duplicator");
  await signUp(page, next);
  await expect(page).toHaveURL("/tools/duplicator");
  await page.waitForLoadState("networkidle");
  await reserve();
});
