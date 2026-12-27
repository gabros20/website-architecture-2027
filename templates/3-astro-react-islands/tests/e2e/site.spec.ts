// What every page of this site does, whatever is on it.
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

test("the browser blocks a script that is not ours", async ({ page }) => {
  await page.goto("/");
  const ran = await page.evaluate(() => {
    const script = document.createElement("script");
    script.textContent = "window.stranger = true";
    document.body.append(script);
    return "stranger" in window;
  });
  expect(ran).toBe(false);
});

test("remembers the theme", async ({ page }) => {
  await page.goto("/");
  await page.locator("#theme").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("a page that Back brings from the memory of the browser learns a theme that changed meanwhile", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("theme", "dark");
    dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("the sitemap has every page that search engines may show", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const listed = [...sitemap.matchAll(/<loc>([^<]+)/g)].map(([, url]) => url);
  // Every finished page names its own address.
  const built = readdirSync("dist", { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".html"))
    .flatMap((file) => /rel="canonical" href="([^"]+)/.exec(readFileSync(`dist/${file}`, "utf8"))?.[1] ?? []);
  expect(built.length).toBeGreaterThan(0);
  expect(new Set(listed)).toEqual(new Set(built));
});
