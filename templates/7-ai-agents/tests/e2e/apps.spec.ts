import { createHash } from "node:crypto";
import { AxeBuilder } from "@axe-core/playwright";
import { createMCPClient } from "@ai-sdk/mcp";
import { expect, type Page } from "@playwright/test";
import { open, register, signIn, test, type Person } from "./person.ts";

// The app of `bun run preview`, forty ports higher. This test does what the app would do.
const site = () => test.info().project.use.baseURL!;
const app = () => `https://ink.example.com:${Number(new URL(site()).port) + 40}/app.json`;
const BACK = "http://127.0.0.1:9/callback";
const secret = "b".repeat(64);
const wanted = () =>
  new URLSearchParams({
    response_type: "code",
    client_id: app(),
    redirect_uri: BACK,
    scope: "assistant offline_access",
    state: "7",
    resource: `${site()}/api/mcp`,
    code_challenge: createHash("sha256").update(secret).digest("base64url"),
    code_challenge_method: "S256",
  });

/** The app sends its person to us. They sign in, and see who asks. */
async function sentHere(page: Page, person: Person) {
  // How an app finds the login: our address says no, and where to look.
  const refused = await page.request.post("/api/mcp", { data: {} });
  const where = /resource_metadata="([^"]+)"/.exec(refused.headers()["www-authenticate"]!)![1]!;
  expect(await (await page.request.get(where)).json()).toMatchObject({ resource: `${site()}/api/mcp` });
  const login = await page.request.get("/.well-known/oauth-authorization-server/api/auth");
  const card = await page.request.get("/.well-known/agent-card.json");
  expect(await card.json()).toMatchObject({ supportedInterfaces: [{ url: `${site()}/api/agent` }] });
  expect((await page.request.post("/api/agent", { data: {} })).status()).toBe(401);
  expect(await login.json()).toMatchObject({ client_id_metadata_document_supported: true });
  await register(page, person);
  await page.route(`${BACK}*`, (route) => route.fulfill({ body: "Back in the app" }));
  await open(page, `/api/auth/oauth2/authorize?${wanted()}`);
  await signIn(page, person);
  await expect(page.getByRole("heading", { name: "Let Ink in?" })).toBeVisible();
}
const answered = (page: Page) => page.waitForURL(`${BACK}*`).then(() => new URL(page.url()).searchParams);

test("an app asks for the assistant, the person lets it in, and later takes that back", async ({ page, person }) => {
  test.slow(); // a long way through many pages
  await sentHere(page, person);
  await expect(page.getByText("The app comes from ink.example.com")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/allow-${test.info().project.name}.png` });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Let it in" }).click();
  const code = (await answered(page)).get("code")!;

  const got = await page.request.post("/api/auth/oauth2/token", {
    headers: { origin: site() },
    form: {
      grant_type: "authorization_code",
      code,
      client_id: app(),
      redirect_uri: BACK,
      code_verifier: secret,
      resource: `${site()}/api/mcp`,
    },
  });
  const { access_token: access } = (await got.json()) as { access_token: string };
  const headers = { Authorization: `Bearer ${access}` };
  const client = await createMCPClient({ transport: { type: "http", url: `${site()}/api/mcp`, headers } });
  const said = await client.callTool({ name: "ask_assistant", arguments: { question: "Hello from Ink" } });
  await client.close();
  const { status, see } = JSON.parse((said.content as { text: string }[])[0]!.text) as { status: string; see: string };
  expect(status).toBe("done");
  // The person sees the whole conversation here.
  await page.goto(see);
  await expect(page.getByText("Hello from Ink").filter({ visible: true }).first()).toBeVisible();

  await open(page, "/assistant/connections");
  const apps = page.getByRole("region", { name: "Apps that may use your assistant" });
  await expect(apps).toContainText(`${site()}/api/mcp`);
  await expect(apps).toContainText("Ink");
  if (process.env.SHOTS)
    await page.screenshot({ path: `${process.env.SHOTS}/apps-${test.info().project.name}.png`, fullPage: true });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await apps.getByRole("button", { name: "Disconnect Ink" }).click();
  await expect(apps.getByText("Ink", { exact: true })).toBeHidden();
  expect((await page.request.post("/api/mcp", { headers, data: {} })).status()).toBe(403);
});

test("a no sends the person back without anything", async ({ page, person }) => {
  await sentHere(page, person);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "No", exact: true }).click();
  const back = await answered(page);
  expect([back.get("error"), back.get("code")]).toEqual(["access_denied", null]);
});

// hungarian:start
test("an app is let in or not in Hungarian too", async ({ page, person }) => {
  await sentHere(page, person);
  await page.goto(page.url().replace("/allow", "/hu/allow"));
  await expect(page.getByRole("heading", { name: "Beengeded? Ink" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Nem", exact: true }).click();
  expect((await answered(page)).get("error")).toBe("access_denied");
});
// hungarian:end

test("a made-up request shows no app", async ({ page, person }) => {
  await register(page, person);
  await open(page, "/allow");
  await signIn(page, person);
  await expect(page.getByRole("heading", { name: "We don't know this app. Start again there." })).toBeVisible();
});
