import { join } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { open, register, signIn, test, type Person } from "./person.ts";

const file = (name: string) => join(import.meta.dirname, "files", name);
async function enter(page: Page, person: Person, path: string) {
  await register(page, person);
  await open(page, path);
  await signIn(page, person);
  await expect(page.getByRole("button", { name: "Add files" })).toBeEnabled();
}
async function choose(page: Page, ...names: string[]) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Add files" }).click();
  await (await chooser).setFiles(names.map(file));
}

test("an answer quotes a file, and the link leads to the place", async ({ page, person }) => {
  test.slow(); // a long way through many pages
  await enter(page, person, "/chat");
  await choose(page, "prices.pdf");
  await expect(page.getByRole("button", { name: "Leave out prices.pdf" })).toBeVisible();
  await page.getByLabel("Your question").fill("How much is the linocut course?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("status")).toHaveText("The answer is ready.", { timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Leave out prices.pdf" })).toHaveCount(0);

  // The same after a reload: then it comes from the saved conversation.
  for (const again of [false, true]) {
    if (again) await page.reload();
    await expect(page.getByRole("blockquote")).toContainText("costs 85 euros and includes all materials.");
    await expect(page.getByRole("link", { name: "prices.pdf, page 2" })).toHaveCount(2);
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("list").getByRole("link", { name: "prices.pdf, page 2" }).last().click();
  await expect(page.getByRole("heading", { name: "prices.pdf" })).toBeVisible();
  await expect(page.locator("[aria-current=true]")).toContainText("Workshops");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("reads Word and Excel, and says what is wrong with a file it can't read", async ({ page, person, stranger }) => {
  test.slow(); // a long way through many pages
  await enter(page, person, "/files");
  await choose(page, "handbook.docx", "stock.xlsx", "scan.pdf", "broken.pdf");
  await expect(page.getByText("There's no text in this file")).toBeVisible();
  await expect(page.getByText("couldn't be read")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("link", { name: "handbook.docx" }).click();
  await expect(page.getByText("Minden árvíztűrő tükörfúrógép-kezelőnek huszonöt nap jár.")).toBeVisible();
  await expect(page.getByText("Május | 3")).toBeVisible();
  const address = page.url();
  await page.getByRole("link", { name: "All files" }).click();
  await page.getByRole("link", { name: "stock.xlsx" }).click();
  await expect(page.getByText("Vermilion pigment | 42")).toBeVisible();

  const other = stranger.page;
  await enter(other, stranger.person, "/files");
  await expect(other.getByText("You haven't added any files yet.")).toBeVisible();
  await open(other, address);
  await expect(other.getByRole("heading", { name: "Nothing here" })).toBeVisible();

  await open(page, "/files");
  await page.getByRole("button", { name: "Delete stock.xlsx" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("link", { name: "stock.xlsx" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "handbook.docx" })).toBeVisible();
});

interface Sent {
  sent: { as: string | null; type: string; width: number; height: number; dark: number }[];
}

test("scanned pages and pictures go to a model, small and with everything on them", async ({ page, person }) => {
  // Chrome doesn't show Playwright what is in a blob, so the page itself looks at the pictures it sends.
  await page.addInitScript(() => {
    const sent: Sent["sent"] = [];
    const send = window.fetch.bind(window);
    Object.assign(window, {
      sent,
      async fetch(input: RequestInfo | URL, init?: RequestInit) {
        if (typeof input === "string" && input.startsWith("/api/files/look")) {
          const picture = init!.body as Blob;
          const image = await createImageBitmap(picture);
          const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
          const pen = canvas.getContext("2d")!;
          pen.drawImage(image, 0, 0);
          const { data } = pen.getImageData(0, 0, image.width, image.height);
          const dark = data.filter((value, i) => i % 4 === 0 && value < 128).length / (data.length / 4);
          const as = new URL(input, location.href).searchParams.get("as");
          sent.push({ as, type: picture.type, width: image.width, height: image.height, dark });
        }
        return send(input, init);
      },
    });
  });
  await enter(page, person, "/files");
  await choose(page, "old-prices.pdf", "ink.png");
  await expect(page.getByRole("link", { name: "ink.png" })).toBeVisible();
  const sent = await page.evaluate(() => (window as unknown as Sent).sent);
  // The first of its three pages has a text of its own, so nobody has to look at it.
  expect(sent.map(({ as }) => as)).toEqual(["page", "page", "picture"]);
  for (const { as, type, width, height, dark } of sent) {
    expect(type).toBe("image/jpeg");
    expect(Math.max(width, height)).toBe(1568);
    expect(width > height).toBe(as === "picture");
    // A page of black, or one where the letters are missing, would both be wrong.
    expect(dark).toBeGreaterThan(0.002);
    expect(dark).toBeLessThan(0.4);
  }

  await page.getByRole("link", { name: "ink.png" }).click();
  await expect(page.getByText("No model is connected yet", { exact: false }).first()).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("link", { name: "All files" }).click();
  await page.getByRole("link", { name: "old-prices.pdf" }).click();
  await expect(page.getByText("This page was typed on a computer, not scanned.")).toBeVisible();
  await expect(page.getByText("Page 3")).toBeVisible();
});

test("a page of the internet is kept like a file", async ({ page, person }) => {
  await enter(page, person, "/files");
  const address = page.getByLabel("Address of a page");
  const save = page.getByRole("button", { name: "Add the page" });
  await address.fill("ink");
  await save.click();
  await expect(page.getByRole("alert")).toContainText("Write the whole address");
  // Inside our own network, and not allowed in the settings.
  await address.fill("https://127.0.0.1/");
  await save.click();
  await expect(page.getByRole("alert")).toContainText("We couldn't read this page.");
  await expect(address).toHaveValue("https://127.0.0.1/");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // The front page of this app, which the settings of the preview allow.
  const own = new URL(page.url()).port;
  await address.fill(`http://127.0.0.1:${own}/`);
  await save.click();
  await expect(page.locator(".files li")).toHaveCount(1);
  await expect(address).toHaveValue("");
  await page.locator(".files li a").click();
  await expect(page.locator(`main a[href="http://127.0.0.1:${own}/"]`)).toHaveAttribute("rel", "noreferrer nofollow");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("only somebody with an account can have a picture looked at", async ({ page }) => {
  expect((await page.request.post("/api/files/look", { data: "x" })).status()).toBe(401);
});
