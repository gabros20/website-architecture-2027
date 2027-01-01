// What every page must pass, in light and dark: no accessibility violation, no console error, nothing the
// security policy blocks, no sideways scroll, also with text at twice its size,
// complete metadata. Add a page to package.json → config.pages and it is covered.
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import pkg from "../../package.json" with { type: "json" };

test.describe("every page, in light and dark, with the security policy on", () => {
  for (const path of pkg.config.pages)
    for (const colorScheme of ["light", "dark"] as const)
      test(`${path} in ${colorScheme}`, async ({ page }) => {
        const errors: string[] = [];
        page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
        page.on("pageerror", (e) => errors.push(e.message));
        // Chromium keeps some blocked scripts out of the console, so listen for them too.
        await page.addInitScript(() =>
          document.addEventListener("securitypolicyviolation", (e) =>
            console.error(`The security policy blocked ${e.blockedURI} (${e.effectiveDirective})`),
          ),
        );
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);

        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);

        // Polled: the reduced-motion rule in kit.css makes every change a 0.01 ms transition, so sizes settle a frame late.
        const tooWide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        await expect.poll(tooWide).toBeLessThanOrEqual(0);
        await page.setViewportSize({ width: 320, height: 700 });
        await expect.poll(tooWide).toBeLessThanOrEqual(0);
        // Text at twice its size, as somebody can set it in the browser. Sizes in pixels wouldn't follow.
        await page.setViewportSize({ width: 390, height: 780 });
        const size = () =>
          page.evaluate(() => parseFloat(getComputedStyle(document.querySelector("h1 ~ *, p")!).fontSize));
        const before = await size();
        await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
        await expect.poll(size).toBeGreaterThan(before * 1.5);
        await expect.poll(tooWide).toBeLessThanOrEqual(0);

        await expect(page).toHaveTitle(/.{5,70}/);
        expect(await page.locator("html").getAttribute("lang")).toBeTruthy();
        expect(errors).toEqual([]);
      });
});

test("a wrong address gets a helpful page", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link").first()).toBeVisible();
});
