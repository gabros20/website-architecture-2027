import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { open, signUp, test } from "./person.ts";

const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.4 ${name}`) });
/** Chooses files once the page listens. Before that the browser would take them, and nobody would hear of it. */
async function choose(page: Page, ...files: ReturnType<typeof pdf>[]) {
  await expect(page.getByRole("button", { name: "Add files" })).toBeEnabled();
  await page.locator("input[type=file]").setInputFiles(files);
}
/** The store, seen from the browser. */
const store = /X-Amz-Signature/;

test("somebody sends two files, gets one back and deletes it", async ({ page, person }) => {
  await open(page, "/uploads");
  await signUp(page, person);
  await expect(page.getByText("You have no files yet.")).toBeVisible();
  await choose(page, pdf("Invoice.pdf"), pdf("Árajánlat 1.pdf"));
  await expect(page.getByRole("link", { name: "Invoice.pdf" })).toBeVisible();
  const second = page.getByRole("link", { name: "Árajánlat 1.pdf" });
  await expect(second).toBeVisible();
  await expect(page.getByRole("list", { name: "On their way" })).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  const coming = page.waitForEvent("download");
  await second.click();
  expect((await coming).suggestedFilename()).toBe("Árajánlat 1.pdf");
  await page.getByRole("button", { name: "Delete Árajánlat 1.pdf" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(second).toHaveCount(0);
});

test("a wrong file says so, and the ones after it still go", async ({ page, person }) => {
  await open(page, "/uploads");
  await signUp(page, person);
  const page2 = { name: "page.html", mimeType: "text/html", buffer: Buffer.from("<script>") };
  await choose(page, page2, pdf("Plan.pdf"));
  await expect(page.getByText("This kind of file doesn't work here.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Plan.pdf" })).toBeVisible();
  await page.getByRole("button", { name: "Leave out page.html" }).click();
  await expect(page.getByText("This kind of file doesn't work here.")).toHaveCount(0);
});

test("one that broke off goes again, and one that takes too long can be stopped", async ({ page, person }) => {
  await open(page, "/uploads");
  await signUp(page, person);
  await page.route(store, (route) => route.abort());
  await choose(page, pdf("Plan.pdf"));
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.unroute(store);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("link", { name: "Plan.pdf" })).toBeVisible();

  // The store takes its time.
  await page.route(store, () => {});
  await choose(page, pdf("Film.pdf"));
  await expect(page.getByRole("progressbar", { name: "Film.pdf" })).toBeVisible();
  await page.getByRole("button", { name: "Stop Film.pdf" }).click();
  await expect(page.getByText("Film.pdf")).toHaveCount(0);
  await page.unroute(store);
  await choose(page, pdf("After.pdf"));
  await expect(page.getByRole("link", { name: "After.pdf" })).toBeVisible();
});

test("when only the answer gets lost, trying again doesn't make a second file", async ({ page, person }) => {
  await open(page, "/uploads");
  await signUp(page, person);
  // Once the store has the file, the server hears the next question, and its answer doesn't come back.
  let isSent = false;
  let isLost = false;
  await page.route(store, async (route) => {
    await route.continue();
    isSent = true;
  });
  await page.route(
    (url) => !url.search.includes("X-Amz"),
    async (route) => {
      if (route.request().method() !== "POST" || !isSent || isLost) return route.continue();
      isLost = true;
      await route.fetch();
      return route.abort();
    },
  );
  await choose(page, pdf("Plan.pdf"));
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("list", { name: "On their way" })).toHaveCount(0);
  await open(page, "/uploads");
  await expect(page.getByRole("link", { name: "Plan.pdf" })).toHaveCount(1);
});
