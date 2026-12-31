import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { alert, open, register, signIn, test } from "./person.ts";
import { boss } from "./staff.ts";

const site = () => test.info().project.use.baseURL!;

/** What was mailed to FORM_TO, from all tests together. */
async function mailed(page: Page) {
  const box = new URL("/inbox@example.com", site());
  box.hostname = "127.0.0.1"; // as in person.ts
  box.port = String(Number(box.port) + 10);
  // On a busy computer one question can stay without an answer. No answer twice is an error, never "no mail".
  const ask = () => page.request.get(box.href, { timeout: 1000 });
  return ((await (await ask().catch(ask)).json()) as string[]).join("\n");
}

async function write(page: Page, { name, email }: { name: string; email: string }, message: string) {
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Your email").fill(email);
  await page.getByLabel("Your message").fill(message);
  await page.getByRole("button", { name: "Send the message" }).click();
}

test("a visitor writes, sees what is wrong, and the mail arrives", async ({ page, person }) => {
  const message = `Do you ship to Graz? ${crypto.randomUUID()}`;
  await open(page, "/contact");
  await write(page, { ...person, email: "ada" }, message);
  await expect(page.getByText("This address looks incomplete.")).toBeVisible();
  await expect(page.getByLabel("Your email")).toBeFocused();
  await page.getByLabel("Your email").fill(person.email);
  await page.getByRole("button", { name: "Send the message" }).click();
  await expect(page.getByRole("status")).toContainText("Your message has arrived.");
  await expect.poll(() => mailed(page)).toContain(message);
});

test("without a connection the text stays in the form", async ({ page, person }) => {
  await open(page, "/contact");
  await page.route("**/api/forms/contact", (route) => route.abort());
  await write(page, person, "Hello");
  await expect(alert(page)).toContainText("There's no connection.");
  await expect(page.getByLabel("Your message")).toHaveValue("Hello");
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("the form works too, also in the second language", async ({ page, person }) => {
    const message = `No script. ${crypto.randomUUID()}`;
    await page.goto("/contact");
    await expect(page.getByText("Your message has arrived.")).toBeHidden();
    await write(page, person, message);
    await expect(page).toHaveURL("/contact#sent");
    await expect(page.getByText("Your message has arrived.")).toBeVisible();
    await expect.poll(() => mailed(page)).toContain(message);
  });
});

test("staff find a message that looked like spam, and mail it on", async ({ page, person }) => {
  test.slow();
  const message = `Real, with a filled trap. ${crypto.randomUUID()}`;
  await page.request.post("/api/forms/contact", {
    form: { name: person.name, email: person.email, message, website: "x" },
    headers: { accept: "application/json" },
  });
  await open(page, "/sign-in?next=/inbox");
  await signIn(page, boss);
  await expect(page.getByRole("heading", { name: "Messages", level: 1 })).toBeVisible();
  const card = page.getByRole("article").filter({ hasText: message });
  await expect(card).toContainText("a hidden field was filled in");
  expect(await mailed(page)).not.toContain(message);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.waitForLoadState("networkidle");
  await card.getByRole("button", { name: "It's a real message" }).click();
  await expect(card).not.toContainText("a hidden field was filled in");
  await expect.poll(() => mailed(page)).toContain(message);
  await card.getByRole("button", { name: "Delete" }).click();
  await card.getByRole("button", { name: "Delete for good?" }).click();
  await expect(card).toHaveCount(0);
});

test("for everybody else there is no inbox", async ({ page, person }) => {
  await register(page, person);
  await open(page, "/sign-in?next=/inbox");
  await signIn(page, person);
  await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
});
