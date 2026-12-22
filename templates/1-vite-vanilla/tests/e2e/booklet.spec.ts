import { expect, test, type Page } from "@playwright/test";

/** Moves a slider the way a person does with the keyboard, but in one step. */
const slide = (page: Page, name: RegExp, value: number) => page.getByRole("slider", { name }).fill(String(value));

test("draws the sheets for the pages you choose", async ({ page }) => {
  await page.goto("/booklet");
  await slide(page, /^Pages/, 22);
  await expect(page.locator("[data-show=sheets]")).toHaveText("6");
  await expect(page.locator("[data-show=empty]")).toHaveText("2");
  await expect(page.getByRole("img", { name: "Sheet 1, front: empty and 1" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Sheet 6, back: 12 and 13" })).toBeVisible();
});

test("a link shows the same booklet to somebody else", async ({ page, context }) => {
  await page.goto("/booklet");
  await slide(page, /^Pages/, 24);
  await page.getByLabel("Paper").selectOption("a3");
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.locator("[data-show=pages]")).toHaveText("24");
  await expect(other.locator("[data-show=size]")).toHaveText("A4");
});

test("the booklet turns its pages, and a sheet shows its four", async ({ page }) => {
  await page.goto("/booklet");
  await slide(page, /^Turn the pages/, 3);
  await expect(page.locator("[data-show=spread]")).toHaveText("Pages 6 and 7");
  await expect(page.locator(".leaf.turned")).toHaveCount(3);
  // What a person sees, not only what the page says: the top leaf on each side.
  const onTop = (side: number) =>
    page.locator(".book").evaluate((book, at) => {
      const box = book.getBoundingClientRect();
      return document.elementFromPoint(box.x + box.width * at, box.y + box.height / 2)?.textContent;
    }, side);
  await page.locator(".book").scrollIntoViewIfNeeded();
  await expect.poll(() => onTop(0.25)).toBe("6");
  await expect.poll(() => onTop(0.75)).toBe("7");
  await page.getByRole("button", { name: "Sheet 2" }).click();
  await expect(page.locator(".face.picked")).toHaveText(["3", "4", "13", "14"]);
});

test("prints one side of a sheet on each page and nothing else", async ({ page }, { project }) => {
  test.skip(!/desktop|phone/.test(project.name), "only Chromium makes a PDF");
  await page.goto("/booklet?pages=16");
  await expect(page.locator(".sheet")).toHaveCount(4);
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  expect(pdf.match(/\/Type \/Page\b/g)).toHaveLength(8);
  // A4 on its side, in points.
  expect(pdf).toMatch(/\/MediaBox \[0 0 84[12][.\d]* 59[45]/);
});

test("a page without the planner does not load it", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", (r) => r.resourceType() === "script" && scripts.push(r.url()));
  await page.goto("/how-to-fold");
  await page.waitForLoadState("networkidle");
  expect(scripts.some((url) => url.includes("site-theme"))).toBe(true);
  expect(scripts.some((url) => url.includes("site-booklet"))).toBe(false);
});

test("remembers the theme", async ({ page }) => {
  await page.goto("/booklet");
  await page.getByRole("button", { name: "Theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.goto("/how-to-fold");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("the browser blocks a script that is not ours", async ({ page }) => {
  await page.goto("/booklet");
  const ran = await page.evaluate(() => {
    const script = document.createElement("script");
    script.textContent = "window.stranger = true";
    document.body.append(script);
    return "stranger" in window;
  });
  expect(ran).toBe(false);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the sheets are readable and no dead button shows", async ({ page }) => {
    await page.goto("/booklet");
    await expect(page.getByText("Sheet 1 has 16 and 1 in front")).toBeVisible();
    await expect(page.getByRole("button", { name: "Print the sheets" })).toBeHidden();
  });
});
