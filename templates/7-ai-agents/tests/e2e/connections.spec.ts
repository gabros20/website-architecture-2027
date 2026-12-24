import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { alert, open, register, signIn, test, type Person } from "./person.ts";

/** The service of `bun run preview`: twenty ports higher. */
const service = () => {
  const url = new URL(test.info().project.use.baseURL!);
  url.port = String(Number(url.port) + 20);
  return url.origin;
};
const status = (page: Page) => page.getByRole("status");
async function enter(page: Page, person: Person, path = "/assistant/connections") {
  await register(page, person);
  await open(page, path);
  await signIn(page, person);
  await page.waitForURL((url) => url.pathname === path);
}
async function connect(page: Page, path: string, key = "") {
  await page.getByLabel("Address of the service").fill(service() + path);
  await page.getByLabel("Key, if").fill(key);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
}
async function ask(page: Page, text: string) {
  await page.getByLabel("Your question").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
}

test("a service with a login: sign in there, switch a tool on, and the assistant uses it", async ({ page, person }) => {
  await enter(page, person);
  // This goes to the login of the service and back.
  await connect(page, "/mcp");
  const add = page.getByRole("combobox", { name: /^add/ });
  await expect(add).toHaveValue("off");
  await expect(page.getByLabel("Address of the service")).toHaveValue("");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
  await add.selectOption("Ask me first");
  await saved;
  await expect(add).toBeEnabled();

  await page.goto("/chat");
  await ask(page, "localhost_add Water the plants");
  const card = page.getByRole("region", { name: "May I do this?" });
  await expect(card).toContainText("localhost_add");
  await expect(card).toContainText("Water the plants");
  await card.getByRole("button", { name: "Yes, do it" }).click();
  await expect(page.getByText("The tool said: Saved")).toBeVisible();
  await expect(status(page)).toHaveText("The answer is ready.");
});

test("a key works too, and disconnecting takes everything away", async ({ page, person }) => {
  await enter(page, person);
  await connect(page, "/mcp", "wrong");
  await expect(alert(page)).toHaveText("This service only lets people in with a key. You get one from the service.");
  await connect(page, "/mcp", "test-key");
  await expect(page.getByRole("heading", { name: "localhost" })).toBeVisible();
  await page.getByRole("button", { name: "Disconnect localhost" }).click();
  await page.getByRole("button", { name: "Disconnect", exact: true }).click();
  await expect(page.getByText("You haven't connected a service yet.")).toBeVisible();
});

test("somebody who comes back without a login hears about it, in their language", async ({ page, person }) => {
  await enter(page, person);
  await page.goto("/api/connections?error=access_denied&state=nothing");
  await expect(alert(page)).toHaveText("You came back without signing in. Nothing was connected.");
  await page.goto("/hu/assistant/connections?failed=true"); // hungarian
  await expect(alert(page)).toHaveText("Belépés nélkül jöttél vissza, így nem kapcsoltunk össze semmit."); // hungarian
});
