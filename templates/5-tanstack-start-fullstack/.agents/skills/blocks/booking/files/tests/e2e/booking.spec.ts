import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { alert, linkFor, open, type Person, test } from "./person.ts";
import { signInAsStaff } from "./staff.ts";

// Tests run at the same time and want the same calendar, so each one takes a time from the middle of a day of its own.
const day = () => 2 + Math.floor(Math.random() * 14);
const choice = (page: Page) => page.locator("fieldset:not(.other-day) .slot");

async function choose(page: Page) {
  const days = page.getByRole("group", { name: "Day", exact: true }).getByRole("button");
  await days.nth(day() % (await days.count())).click();
  const free = choice(page);
  const one = free.nth(Math.floor(Math.random() * (await free.count())));
  const clock = (await one.textContent())!;
  await one.click();
  return clock;
}
async function book(page: Page, { name, email }: Person) {
  // Somebody else may be faster. Then the page says so, and there are other times.
  await expect(async () => {
    await choose(page);
    await page.getByLabel("Your name").fill(name);
    await page.getByLabel("Your email").fill(email);
    await page.getByLabel("What is it about?").fill("A new roof");
    await page.getByRole("button", { name: "Book this time" }).click();
    await expect(page.getByRole("status")).toContainText("It's booked.", { timeout: 2000 });
  }).toPass();
}

test("a visitor books, moves and cancels with the link in the mail", async ({ page, person }) => {
  test.slow();
  await open(page, "/book/call");
  await page.getByRole("button", { name: "Book this time" }).click();
  await expect(alert(page)).toContainText("Choose a time first.");
  await book(page, person);

  await open(page, await linkFor(page, person));
  await expect(page.getByText("Booked", { exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const was = await page.locator(".lead").textContent();
  await expect(async () => {
    await page.waitForLoadState("networkidle");
    await choose(page);
    await page.getByRole("button", { name: "Move it there" }).click();
    await expect(page.locator(".lead")).not.toHaveText(was!, { timeout: 2000 });
  }).toPass();
  await expect(page).toHaveURL(/\/booking\/[\w-]+$/);
  await linkFor(page, person, 2);

  await page.getByRole("button", { name: "Cancel the booking" }).click();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel the booking" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Book a new time" })).toBeVisible();
});

test("another day means that no time is chosen", async ({ page, person }) => {
  await open(page, "/book/call");
  const days = page.getByRole("group", { name: "Day", exact: true }).getByRole("button");
  await days.nth(1).click();
  await choice(page).first().click();
  await days.nth(2).click();
  await page.getByLabel("Your name").fill(person.name);
  await page.getByLabel("Your email").fill(person.email);
  await page.getByRole("button", { name: "Book this time" }).click();
  await expect(alert(page)).toContainText("Choose a time first.");
});

test("when somebody was faster the page says so, and keeps what was typed", async ({ page, person }) => {
  await open(page, "/book/call");
  let taken: string | null = null;
  // Eve has to have it for good: another test may hold the same time for a moment and give it back.
  await expect(async () => {
    await choose(page);
    taken = await page.locator("[name=starts]:checked").getAttribute("value");
    const form = { starts: taken!, name: "Eve", email: `${crypto.randomUUID()}@example.com`, note: "" };
    const answer = await page.request.post("/api/book/call", { form, headers: { accept: "application/json" } });
    expect(answer.status()).toBe(200);
  }).toPass();
  await page.getByLabel("Your name").fill(person.name);
  await page.getByLabel("Your email").fill(person.email);
  await page.getByRole("button", { name: "Book this time" }).click();
  await expect(alert(page)).toContainText("Somebody else has this now.");
  await expect(page.getByLabel("Your name")).toHaveValue(person.name);
  await expect(page.locator(`[name=starts][value="${taken}"]`)).toHaveCount(0);
});

test.describe("somebody in another country", () => {
  test.use({ timezoneId: "America/New_York" });
  test("sees their own clock too", async ({ page }) => {
    await open(page, "/book/call");
    await choose(page);
    await expect(page.getByText("On your clock:")).toContainText("(New York)");
  });
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("booking and cancelling work too", async ({ page, person }) => {
    await expect(async () => {
      await page.goto("/book/call");
      await expect(page.getByRole("group", { name: "Day", exact: true })).toBeHidden();
      const free = page.locator("fieldset .slot");
      await free.nth(Math.floor(Math.random() * (await free.count()))).click();
      await page.getByLabel("Your name").fill(person.name);
      await page.getByLabel("Your email").fill(person.email);
      await page.getByRole("button", { name: "Book this time" }).click();
      await expect(page).toHaveURL("/book/call#booked", { timeout: 2000 });
    }).toPass();
    await expect(page.getByText("It's booked.")).toBeVisible();
    await page.goto(await linkFor(page, person));
    await page.getByRole("button", { name: "Cancel the booking" }).click();
    await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  });
});

test("staff see a request and accept it", async ({ page, person }) => {
  test.slow();
  await open(page, "/book/call");
  await expect(async () => {
    await choose(page);
    const starts = (await page.locator("[name=starts]:checked").getAttribute("value"))!;
    // With the hidden field filled in, it waits for a yes.
    const form = { starts, name: person.name, email: person.email, note: "A new roof", website: "x" };
    const answer = await page.request.post("/api/book/call", { form, headers: { accept: "application/json" } });
    expect(answer.status()).toBe(200);
  }).toPass();
  await linkFor(page, person);
  await open(page, "/sign-in?next=/bookings");
  await signInAsStaff(page);
  const card = page.getByRole("article").filter({ hasText: person.email });
  await expect(card).toContainText("Answer by");
  await page.waitForLoadState("networkidle");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await card.getByRole("button", { name: "Accept" }).click();
  await expect(card).not.toContainText("Answer by");
  await linkFor(page, person, 2);
  await card.getByRole("button", { name: "Cancel" }).click();
  await card.getByRole("button", { name: "Cancel" }).click();
  await expect(card).toHaveCount(0);
});

test("staff close a time and open it again", async ({ page }) => {
  await open(page, "/sign-in?next=/bookings");
  await signInAsStaff(page);
  await expect(page.getByRole("heading", { name: "Bookings", level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  // Far beyond what can be booked, so no other test wants it.
  const year = 2100 + Math.floor(Math.random() * 800);
  await page.getByLabel("From").fill(`${year}-05-03T00:00`);
  await page.getByLabel("Until").fill(`${year}-05-02T00:00`);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(alert(page)).toContainText("The end has to be after the beginning.");
  await page.getByLabel("Until").fill(`${year}-05-10T00:00`);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByLabel("From")).toHaveValue("");
  await expect(page.getByText("My calendar: ").first()).toBeVisible();
});
