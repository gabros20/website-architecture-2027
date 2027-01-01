import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { open, register, signIn, test, type Person } from "./person.ts";

const question = (page: Page) => page.getByLabel("Your question");
const status = (page: Page) => page.getByRole("status");
/** A new person asks for an email, and the assistant asks back. */
async function askForMail(page: Page, person: Person) {
  await register(page, person);
  await open(page, "/chat");
  await signIn(page, person);
  await expect(question(page)).toBeVisible();
  await page.waitForLoadState("networkidle");
  await question(page).fill("Send me an email about ink");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(status(page)).toHaveText("The assistant waits for your answer.");
}

test("the assistant asks before it sends a mail, also after a reload, and goes on after a yes", async ({
  page,
  person,
}) => {
  await askForMail(page, person);
  await page.reload();
  const card = page.getByRole("region", { name: "May I do this?" });
  await expect(card).toContainText("Send me an email about ink");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await card.getByRole("button", { name: "Yes, do it" }).click();
  await expect(page.getByText("The email is on its way.")).toBeVisible();
  await expect(card).toBeHidden();
  await expect(status(page)).toHaveText("The answer is ready.");
  await page.reload();
  await expect(page.getByText("The email is on its way.")).toBeVisible();
  await expect(card).toBeHidden();
});

test("a yes for a while is listed, and can be taken back", async ({ page, person }) => {
  test.slow();
  await askForMail(page, person);
  await page.getByLabel("Don't ask me for 90 days").check();
  await page.getByRole("button", { name: "Yes, do it" }).click();
  await expect(page.getByText("The email is on its way.")).toBeVisible();
  const again = async () => {
    await page.goto("/chat");
    await page.waitForLoadState("networkidle");
    await question(page).fill("Send me an email about paper");
    await page.getByRole("button", { name: "Send" }).click();
  };
  await again();
  await expect(status(page)).toHaveText("The answer is ready.");
  await page.goto("/assistant/connections");
  const allowed = page.getByRole("region", { name: "Done without asking" });
  await expect(allowed.getByText(/^Until /)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await allowed.getByRole("button", { name: "Ask me again" }).click();
  await expect(allowed).toBeHidden();
  await again();
  await expect(status(page)).toHaveText("The assistant waits for your answer.");
});

test("after a no nothing happens, and the conversation goes on", async ({ page, person }) => {
  await askForMail(page, person);
  await page.getByRole("region", { name: "May I do this?" }).getByRole("button", { name: "No" }).click();
  await expect(page.getByText("All right, I didn't send it.")).toBeVisible();
  await expect(page.getByText("Not done")).toBeVisible();
});

test("whoever writes something else instead has said no", async ({ page, person }) => {
  await askForMail(page, person);
  await question(page).fill("Never mind");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("You wrote: “Never mind”")).toBeVisible();
  await expect(page.getByRole("region", { name: "May I do this?" })).toBeHidden();
});

test("words in between reach the answer that is being made", async ({ page, person }) => {
  test.slow();
  await register(page, person);
  await open(page, "/chat");
  await signIn(page, person);
  await page.waitForLoadState("networkidle");
  // A slow connection: what the person adds must not overtake the question.
  await page.route("**/api/chat", async (route) => {
    await new Promise((done) => setTimeout(done, 700));
    await route.continue();
  });
  await question(page).fill("Tell me something, slowly");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  await question(page).fill("Blue, please");
  await page.getByRole("button", { name: "Send" }).click();
  // They stand there at once, long before the assistant gets to them.
  await expect(page.getByText("You added: Blue, please")).toBeVisible({ timeout: 2000 });
  await expect(page.getByText("counts against your limits")).toBeHidden();
  await expect(page.getByText("You wrote: “Blue, please”")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("You added: Blue, please")).toHaveCount(1);
  await expect(status(page)).toHaveText("The answer is ready.", { timeout: 20_000 });
});

test("words that the assistant hasn't read yet come back when somebody presses stop", async ({ page, person }) => {
  await register(page, person);
  await open(page, "/chat");
  await signIn(page, person);
  await page.waitForLoadState("networkidle");
  await page.route("**/api/chat", async (route) => {
    await new Promise((done) => setTimeout(done, 700));
    await route.continue();
  });
  await question(page).fill("Tell me something, slowly");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  await question(page).fill("Blue, please");
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(question(page)).toHaveValue("Blue, please");
  await expect(page.getByText("You added: Blue, please")).toBeHidden();
  // They are in the box and nowhere else.
  await expect(page.getByText("You stopped this answer.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "You asked" })).toHaveCount(1);
});

test("words that nobody read come back when the answer ends early", async ({ page, person }) => {
  await register(page, person);
  await open(page, "/chat");
  await signIn(page, person);
  await page.waitForLoadState("networkidle");
  // The answer begins on the server, and the page hears that the model has gone down.
  await page.route("**/api/chat", async (route) => {
    const request = route.request();
    void page.request.post(request.url(), { data: request.postDataJSON() as object }).catch(() => {});
    await new Promise((done) => setTimeout(done, 2_500));
    const body = `data: ${JSON.stringify({ type: "end", status: "modelDown" })}\n\n`;
    await route.fulfill({ contentType: "text/event-stream", body });
  });
  await question(page).fill("Tell me something, slowly");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  await page.waitForTimeout(500);
  await question(page).fill("Blue, please");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("The model didn't answer.")).toBeVisible();
  await expect(question(page)).toHaveValue("Blue, please");
  await expect(page.getByRole("heading", { name: "You asked" })).toHaveCount(1);
});
