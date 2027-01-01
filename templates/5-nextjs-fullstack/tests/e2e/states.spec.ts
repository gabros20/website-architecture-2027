import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

let states: ChildProcess;
let site = "";
test.beforeAll(async () => {
  states = spawn("bun", ["scripts/states.ts", "0"], { stdio: ["ignore", "pipe", "inherit"] });
  const [line] = (await once(states.stdout!, "data")) as [Buffer];
  site = line.toString().trim();
});
test.afterAll(() => states.kill());

for (const colorScheme of ["light", "dark"] as const)
  test(`every state of every part can be read and fits, ${colorScheme}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ colorScheme });
    const wrong: string[] = [];
    page.on("pageerror", (error) => wrong.push(`${page.url()}: ${error.message}`));
    const links = (where: string) =>
      page.locator(where).evaluateAll((all: HTMLAnchorElement[]) => all.map(({ href }) => href));
    await page.goto(site);
    await expect(page.getByRole("main").getByRole("link")).not.toHaveCount(0);
    for (const language of await links("header [hreflang]")) {
      await page.goto(language);
      for (const part of await links("main a")) {
        await page.goto(part);
        await expect(page.getByRole("main").getByRole("region")).not.toHaveCount(0);
        // Two searches are on it only because it shows two pages at once.
        const { violations } = await new AxeBuilder({ page }).disableRules("landmark-unique").analyze();
        for (const { id, nodes } of violations) wrong.push(`${part}: ${id} ${nodes[0]!.html}`);
        for (const size of ["", "200%"]) {
          const wide = await page.evaluate((to) => {
            document.documentElement.style.fontSize = to;
            return document.documentElement.scrollWidth - innerWidth;
          }, size);
          if (wide > 0) wrong.push(`${part}: ${wide} pixels too wide${size && " with text at twice its size"}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
