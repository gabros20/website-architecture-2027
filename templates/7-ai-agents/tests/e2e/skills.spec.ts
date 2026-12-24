import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { open, register, signIn, test } from "./person.ts";

test("a draft of the assistant waits, and a file of somebody else works", async ({ page, person }) => {
  await register(page, person);
  await open(page, "/chat");
  await signIn(page, person);
  await page.getByLabel("Your question").fill("Make this a skill");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("I've written a draft.")).toBeVisible();

  await page.goto("/assistant/skills");
  const draft = page.getByRole("region", { name: "ink-order" });
  await expect(draft.getByText("Write the order as a table")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await draft.getByRole("button", { name: "Switch it on" }).click();
  await expect(page.getByRole("heading", { name: "Drafts to read" })).toBeHidden();
  await expect(draft.getByText("Write the order as a table")).toBeHidden();

  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Open a SKILL.md" }).click(),
  ]);
  const text =
    "---\nname: weekly-report\ndescription: Writes the report for Friday.\nallowed-tools: mail_me\n---\n\n1. Read *the* notes.";
  await chooser.setFiles({ name: "SKILL.md", mimeType: "text/markdown", buffer: Buffer.from(text) });
  await expect(page.getByLabel("Name")).toHaveValue("weekly-report");
  await page.getByRole("button", { name: "Save" }).click();
  const report = page.getByRole("region", { name: "weekly-report" });
  await expect(report.getByText("Writes the report for Friday.")).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue("");

  const [file] = await Promise.all([
    page.waitForEvent("download"),
    report.getByRole("button", { name: "Download" }).click(),
  ]);
  expect(file.suggestedFilename()).toBe("SKILL.md");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert")).toHaveText("Give the skill a name of letters and digits, up to 64 characters.");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  await page.goto("/chat");
  await page.getByLabel("Your question").fill("use_skill weekly-report");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.locator(".answer").getByText("Read the notes.")).toBeVisible();
});
