import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { alert, linkFor, open, register, signIn, signUp, test } from "./person.ts";

async function makeTeam(page: Page, name: string) {
  await page.getByLabel("Name of the team").fill(name);
  await page.getByRole("button", { name: "Create the team" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
}
async function invite(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send the invitation" }).click();
  await expect(page.getByRole("status")).toContainText("on its way");
}

test("somebody makes a team, invites a second person, hands it over and leaves", async ({ page, person, stranger }) => {
  test.slow();
  const other = stranger.page;
  await open(page, "/teams");
  await signUp(page, person);
  await expect(page.getByText("You aren't in a team yet.")).toBeVisible();
  await page.getByRole("button", { name: "Create the team" }).click();
  await expect(page.getByText("Write a name for the team.")).toBeVisible();
  await makeTeam(page, "Roofers");
  await register(other, stranger.person);
  await invite(page, stranger.person.email);
  await expect(page.getByRole("button", { name: `Take back ${stranger.person.email}` })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // The link leads through the login and back.
  await open(other, await linkFor(other, stranger.person, 2));
  await signIn(other, stranger.person);
  await expect(other.getByText("You are invited to this team:")).toContainText("Roofers");
  await other.getByRole("button", { name: "Join the team" }).click();
  await expect(other.getByRole("heading", { level: 1 })).toHaveText("Roofers");
  await expect(other.getByRole("button", { name: "Delete" })).toHaveCount(0);
  await expect(other.getByRole("button", { name: /Make/ })).toHaveCount(0);

  // The last owner can't go. After handing over they can.
  await open(page, page.url());
  const sure = page.getByRole("button", { name: "Leave", exact: true });
  await sure.click();
  await expect(page.getByRole("button", { name: "Stay" })).toBeFocused();
  await sure.click();
  await expect(alert(page)).toContainText("A team needs an owner.");
  await page.getByRole("button", { name: `Make owner ${stranger.person.name}` }).click();
  await expect(page.getByRole("button", { name: `Make member ${stranger.person.name}` })).toBeVisible();
  await page.getByRole("button", { name: `Make member ${person.name}` }).click();
  await expect(page.getByRole("button", { name: "Send the invitation" })).toHaveCount(0);
  await open(page, page.url());
  await sure.click();
  await sure.click();
  await expect(page).toHaveURL(/\/teams$/);
  await expect(page.getByText("You aren't in a team yet.")).toBeVisible();
});

test("an invitation in the wrong account doesn't say which team it is, and a used one helps on", async ({
  page,
  person,
  stranger,
}) => {
  await open(page, "/teams");
  await signUp(page, person);
  await makeTeam(page, "Secret plans");
  const email = `${crypto.randomUUID()}@example.com`;
  await invite(page, email);
  const link = await linkFor(page, { ...person, email });
  const other = stranger.page;
  await open(other, link);
  await signUp(other, stranger.person);
  await expect(other.getByText("went to another email address")).toBeVisible();
  await expect(other.getByText("Secret plans")).toHaveCount(0);

  await page.getByRole("button", { name: "Take back" }).click();
  await expect(page.getByRole("heading", { name: "Invited" })).toHaveCount(0);
  await open(other, link);
  await expect(other.getByText("has been used or is too old")).toBeVisible();
  await other.getByRole("link", { name: "Your teams" }).click();
  await expect(other.getByText("You aren't in a team yet.")).toBeVisible();
  const team = new URL(page.url()).pathname;
  expect((await other.goto(team))!.status()).toBe(404);
});

test("an owner renames a team and deletes it", async ({ page, person }) => {
  await open(page, "/teams");
  await signUp(page, person);
  await makeTeam(page, "Roofers");
  await page.getByLabel("Name of the team").fill("Roofers & Sons");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Roofers & Sons");
  await expect(page.getByLabel("Name of the team")).toHaveValue("Roofers & Sons");
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/teams$/);
  await expect(page.getByText("Roofers & Sons")).toHaveCount(0);
});
