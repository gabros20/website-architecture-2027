// Every public page exists in both languages, and the Hungarian one has no English left on it.
import { expect } from "@playwright/test";
import machines from "../../src/features/catalogue/tools.json" with { type: "json" }; // example
import { en } from "../../src/words/en.ts";
import { hu } from "../../src/words/hu.ts";
import { alert, open, register, test } from "./person.ts";

const paths = ["/", "/sign-in", "/forgot-password", "/new-password", "/confirm-email", "/no-such-page"];
paths.push("/tools", "/tools/platen-press"); // example
const hungarian = (path: string) => (path === "/" ? "/hu" : `/hu${path}`);

const strings = (value: unknown): string[] =>
  typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(strings) : [];
/** The English sentences: more than one word, and not the same in Hungarian. */
const same = new Set(strings(hu));
const sentences = strings(en);
sentences.push(...machines.flatMap((m) => [m.name, m.note])); // example
const english = sentences.filter((text) => text.includes(" ") && !same.has(text));

for (const path of paths)
  test(`${path} opens in both languages, and the switch leads there and back`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.getByRole("link", { name: "Magyar" }).click();
    await expect(page).toHaveURL(hungarian(path));
    await expect(page.locator("html")).toHaveAttribute("lang", "hu");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);

    const read = await page.evaluate(() =>
      [
        document.title,
        document.body.innerText,
        ...[...document.querySelectorAll("[aria-label], [alt], [placeholder], meta[content]")].flatMap((element) =>
          ["aria-label", "alt", "placeholder", "content"].map((name) => element.getAttribute(name) ?? ""),
        ),
        ...[...document.querySelectorAll(".sr")].map((element) => element.textContent),
      ].join("\n"),
    );
    expect(english.filter((text) => read.includes(text))).toEqual([]);

    await page.getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(path);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

test("a page names itself and its other language to search engines", async ({ page, baseURL }) => {
  await page.goto("/hu/sign-in");
  const href = (selector: string) => page.locator(`head link${selector}`).getAttribute("href");
  expect(await href('[rel="canonical"]')).toBe(`${baseURL}/hu/sign-in`);
  expect(await href('[hreflang="en"]')).toBe(`${baseURL}/sign-in`);
  expect(await href('[hreflang="hu"]')).toBe(`${baseURL}/hu/sign-in`);
  expect(await href('[hreflang="x-default"]')).toBe(`${baseURL}/sign-in`);
});

test("the sitemap lists both languages", async ({ request }) => {
  const map = await (await request.get("/sitemap.xml")).text();
  expect(map).toContain("/hu</loc>");
  expect(map).toContain("/tools/platen-press</loc>"); // example
  expect(map).toContain("/hu/tools/platen-press</loc>"); // example
});

test("links stay in the page's language, and /hu has one address", async ({ page, request }) => {
  await page.goto("/hu/");
  await expect(page).toHaveURL("/hu");
  await page.getByRole("navigation").getByRole("link", { name: "Belépés" }).click();
  await expect(page).toHaveURL("/hu/sign-in");
  expect((await request.get("/hu/no-such-page")).status()).toBe(404);
  // The folder is called [lang], but English has no prefix: one page, one address.
  expect((await request.get("/en/sign-in")).status()).toBe(404);
});

test("the header fits a narrow phone in both languages", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  for (const path of ["/", "/hu"]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test("the login service's refusals are said in Hungarian", async ({ page, person }) => {
  await open(page, "/hu/sign-in");
  await page.getByLabel("E-mail-cím").fill(person.email);
  await page.getByLabel("Jelszó").fill("not the password");
  await page.getByRole("button", { name: "Belépés" }).click();
  await expect(alert(page)).toHaveText("Nem jó az e-mail-cím vagy a jelszó.");
});

test("a login link in another language stays on this site too", async ({ page, person }) => {
  await open(page, `/hu/sign-in?next=${encodeURIComponent("/hu//evil.example")}`);
  await register(page, person);
  await page.getByLabel("E-mail-cím").fill(person.email);
  await page.getByLabel("Jelszó").fill(person.password);
  await page.getByRole("button", { name: "Belépés" }).click();
  await expect(page.getByRole("button", { name: "Kilépés" })).toBeVisible();
  await expect(page).toHaveURL("/hu/account");
});
