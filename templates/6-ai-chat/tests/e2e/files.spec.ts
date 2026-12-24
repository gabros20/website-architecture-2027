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
