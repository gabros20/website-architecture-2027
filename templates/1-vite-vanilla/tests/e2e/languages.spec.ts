// Both languages of every page: they open, say which language they are, lead to each other, and no English word
// of src/words/ is left on a Hungarian page.
import { expect, test, type Page } from "@playwright/test";
import en from "../../src/words/en.ts";
import hu from "../../src/words/hu.ts";

const pages = [
  ["/", "/hu"],
  ["/booklet", "/hu/booklet"],
  ["/how-to-fold", "/hu/how-to-fold"],
] as const;

/** Everything a person can read or hear: text outside quoted code and test names, labels, title, description. */
const heard = (page: Page) =>
  page.evaluate(() => {
    const found = [document.title, document.querySelector<HTMLMetaElement>("meta[name=description]")!.content];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode())
      if (!walk.currentNode.parentElement!.closest("code, .code, [lang=en], script")) {
        found.push(walk.currentNode.textContent!);
      }
    for (const el of document.querySelectorAll("[aria-label], [aria-valuetext], [alt], [title], [placeholder]"))
      for (const name of ["aria-label", "aria-valuetext", "alt", "title", "placeholder"])
        found.push(el.getAttribute(name) ?? "");
    return found.map((text) => text.replace(/\s+/g, " ").trim()).filter(Boolean);
  });

/** English words that have a different Hungarian one. A sentence may not appear anywhere, one word not alone. */
const english = Object.entries(en)
  .filter(([key, text]) => text !== hu[key as keyof typeof en] && !text.includes("{"))
  .map(([, text]) => text);

for (const [first, second] of pages)
  test(`${first} and ${second} are the same page in two languages`, async ({ page }) => {
    await page.goto(first);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.getByRole("link", { name: "Magyar" }).click();
    await expect(page).toHaveURL(new RegExp(`${second}/?$`));
    await expect(page.locator("html")).toHaveAttribute("lang", "hu");
    for (const [lang, path] of [
      ["en", first],
      ["hu", second],
    ] as const)
      await expect(page.locator(`link[hreflang=${lang}]`)).toHaveAttribute("href", new RegExp(`${path}$`));
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", new RegExp(`${second}$`));
    await page.getByRole("link", { name: "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(new URL(page.url()).pathname).toBe(first);
  });

for (const [, path] of pages)
  test(`${path} has no English left on it`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const texts = await heard(page);
    const left = english.filter((word) =>
      texts.some((text) => text === word || (word.includes(" ") && text.includes(word))),
    );
    expect(left).toEqual([]);
  });

test("the Hungarian planner speaks Hungarian while you use it", async ({ page }) => {
  await page.goto("/hu/booklet");
  await page.getByRole("slider", { name: /^Oldalszám/ }).fill("22");
  await expect(page.getByRole("img", { name: "1. ív eleje: üres és 1" })).toBeVisible();
  await page.getByRole("slider", { name: /^Lapozás/ }).fill("3");
  await expect(page.locator("[data-show=spread]")).toHaveText("6. és 7. oldal");
  await expect(page.getByRole("button", { name: "2. ív" })).toBeVisible();
  expect((await heard(page)).filter((text) => /\b(Sheet|Pages|empty|cover)\b/.test(text))).toEqual([]);
});

test("a wrong address under /hu/ gets the Hungarian page", async ({ page }) => {
  await page.goto("/hu/nincs-ilyen");
  await expect(page.locator("html")).toHaveAttribute("lang", "hu");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(hu["lost.title"]);
});

test("/hu/ opens the Hungarian start page", async ({ page }) => {
  await page.goto("/hu/");
  await expect(page.locator("html")).toHaveAttribute("lang", "hu");
});

test("the sitemap lists both languages", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const path of pages.flat()) expect(sitemap).toContain(`${path}</loc>`);
});
