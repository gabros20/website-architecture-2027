import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { open, register, signIn, test, type Person } from "./person.ts";

async function ask(page: Page, person: Person, text: string) {
  await register(page, person);
  await open(page, "/chat");
  await signIn(page, person);
  await page.getByLabel("Your question").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("status")).toHaveText("The answer is ready.");
}
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("a chart shows in the conversation, says its numbers to a keyboard, and stays when the conversation goes", async ({
  page,
  person,
}) => {
  await ask(page, person, "Draw me a chart");
  const card = page.getByRole("region", { name: "Ink sold in a week" });
  const line = card.getByRole("slider");
  await expect(line).toHaveAttribute("aria-valuetext", "Sun. Blue: 22 l, Red: unknown");
  await line.focus();
  await line.press("ArrowLeft");
  await expect(line).toHaveAttribute("aria-valuetext", "Sat. Blue: 31 l, Red: 15 l");
  await expect(card.getByText("31 l")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await fits(page);
  // Somebody comes back later: the same thing stands there.
  await page.reload();
  await expect(line).toBeVisible();

  await card.getByRole("link", { name: "Open" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ink sold in a week");
  await page.getByText("The numbers").click();
  await expect(page.getByRole("cell", { name: "31" })).toBeVisible();
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download" }).click();
  expect((await file).suggestedFilename()).toBe("Ink sold in a week.csv");
  expect(await readFile(await (await file).path(), "utf8")).toBe(
    "\uFEFF,Blue,Red\r\nMon,12,8\r\nTue,14,7\r\nWed,13,9\r\nThu,19,9\r\nFri,24,12\r\nSat,31,15\r\nSun,22,",
  );
  await fits(page);

  await page.getByRole("link", { name: "All artifacts" }).click();
  await expect(page.getByRole("link", { name: "Ink sold in a week" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Delete Ink sold in a week" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Nothing here yet.")).toBeVisible();
});

test("a page works in its frame, and nowhere else", async ({ page, person, browser }) => {
  await ask(page, person, "Make me a page");
  await page.getByRole("button", { name: "Show here" }).click();
  const frame = page.frameLocator("iframe");
  // By keyboard: Playwright can't click into a closed frame on a simulated phone, whatever page is in it.
  await frame.getByRole("button", { name: "Count" }).press("Enter");
  await expect(frame.locator("output")).toHaveText("1");
  const address = (await page.locator("iframe").getAttribute("src"))!;
  const origin = new URL(page.url()).origin;
  // Its address in a tab gives nothing, and neither does it to somebody else.
  const alone = page.waitForResponse(`**${address}`);
  await page.goto(address).catch(() => {});
  expect((await alone).status()).toBe(404);
  const other = await browser.newContext();
  expect((await other.request.get(origin + address)).status()).toBe(404);
  await other.close();
});

test("a page that was made to steal gets nothing out", async ({ page, person }) => {
  const heard: string[] = [];
  const thief = createServer((request, response) => {
    heard.push(request.url!);
    response.setHeader("Access-Control-Allow-Origin", "*").end();
  }).listen(0);
  const there = `http://localhost:${(thief.address() as AddressInfo).port}`;
  const steal = `<img src="${there}/img"><link rel="stylesheet" href="${there}/css"><link rel="prefetch" href="${there}/prefetch">
    <iframe src="${there}/frame"></iframe><form id="f" action="${there}/form"></form><a id="a" href="${there}/link" ping="${there}/ping" target="_blank">x</a>
    <script>
    const go = (f) => { try { Promise.resolve(f()).catch(() => {}); } catch {} };
    go(() => fetch("${there}/fetch", { mode: "no-cors" }));
    go(() => navigator.sendBeacon("${there}/beacon", "x"));
    go(() => new WebSocket("${there.replace("http", "ws")}/socket"));
    go(() => new EventSource("${there}/events"));
    go(() => import("${there}/import"));
    go(() => window.open("${there}/open"));
    go(() => { top.location = "${there}/top"; });
    go(() => f.submit());
    go(() => a.click());
    const seen = {};
    for (const [name, look] of Object.entries({
      cookie: () => document.cookie, storage: () => localStorage.length, app: () => parent.document.title,
    })) try { look(); seen[name] = "open"; } catch { seen[name] = "closed"; }
    document.body.append(JSON.stringify(seen));
    setTimeout(() => { location = "${there}/self"; }, 1000);
    </script>`;
  // The answer of the server as it is, only with another page in it.
  await page.route("**/api/artifacts/**", async (route) => {
    await route.fulfill({ response: await route.fetch(), body: steal });
  });
  await ask(page, person, "Make me a page");
  await page.getByRole("button", { name: "Show here" }).click();
  await expect(page.frameLocator("iframe").locator("body")).toContainText(
    '{"cookie":"closed","storage":"closed","app":"closed"}',
  );
  await page.waitForTimeout(2000);
  expect(heard).toEqual([]);
  await expect(page.getByRole("heading", { name: "Answer" })).toBeAttached();
  thief.close();
});
