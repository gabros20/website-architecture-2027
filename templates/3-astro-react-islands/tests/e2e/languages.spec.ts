// Both languages: the right lang, a switch that leads to the same page, and no English left on the Hungarian one.
import { expect, test } from "@playwright/test";
import pkg from "../../package.json" with { type: "json" };
import tools from "../../src/data/tools.json" with { type: "json" };
import { en } from "../../src/i18n/en.ts";

const pages = pkg.config.pages.filter((path) => !/^\/hu(\/|$)/.test(path));
const hungarian = (path: string) => (path === "/" ? "/hu" : `/hu${path}`);

/** Every sentence in the words file. Single words are left out: names like "Astro" are the same in both. */
function sentences(words: object): string[] {
  return Object.values(words).flatMap((value) => {
    if (typeof value !== "string") return sentences(value as object);
    return value.includes(" ") && !value.includes("{") ? [value] : [];
  });
}
const english = [...sentences(en), ...tools.flatMap((tool) => [tool.name, tool.note])];

for (const path of pages)
  test(`${path} is there in both languages, and the switch keeps the page`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.getByRole("link", { name: "Magyar" }).click();
    await expect(page).toHaveURL(hungarian(path));
    await expect(page.locator("html")).toHaveAttribute("lang", "hu");
    await expect(page.locator("link[rel=alternate][hreflang=en]")).toHaveAttribute("href", new RegExp(`${path}$`));
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", new RegExp(`${hungarian(path)}$`));
    await page.getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(path);
  });

for (const path of pages)
  test(`${hungarian(path)} has no English left`, async ({ page }) => {
    await page.goto(hungarian(path));
    // Everything a person can read or hear: text, names for screen readers, title and description.
    const heard = await page.evaluate(() =>
      [
        document.title,
        document.querySelector<HTMLMetaElement>("meta[name=description]")?.content,
        document.body.textContent,
        ...[...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")),
      ].join("\n"),
    );
    expect(english.filter((text) => heard.includes(text))).toEqual([]);
  });

test("the form speaks Hungarian when something is missing", async ({ page }) => {
  await page.goto("/hu/tools/platen-press");
  const button = page.getByRole("button", { name: "Foglalás" });
  await button.scrollIntoViewIfNeeded();
  await expect(page.locator("astro-island[component-export=ReservationForm]")).not.toHaveAttribute("ssr");
  await button.click();
  await expect(page.getByText("Írd be a neved, hogy tudjuk, kinek adjuk oda.")).toBeVisible();
});

test("one plan for both languages", async ({ page }) => {
  await page.goto("/plan");
  const add = page.getByRole("button", { name: "Add Platen press" });
  await add.scrollIntoViewIfNeeded();
  await expect(page.locator("astro-island:has(button:has-text('Platen press'))")).not.toHaveAttribute("ssr");
  await add.click();
  await expect(page.getByTestId("cost")).toHaveText("€64");
  await page.goto("/hu/plan");
  await page.getByTestId("cost").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("cost")).toHaveText(/^64\s€$/);
});

test("a wrong Hungarian address gets help in Hungarian", async ({ page }) => {
  await page.goto("/hu/nincs-ilyen");
  await expect(page.locator("main [lang=hu]").getByRole("link", { name: "Irány a tervező" })).toBeVisible();
});
