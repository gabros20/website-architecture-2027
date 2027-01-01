import { expect, type Page } from "@playwright/test";
import { codeFor } from "../../scripts/code.ts";
import { type Person, signIn } from "./person.ts";

/** Somebody who runs the product. seeds/staff.ts puts them into the database, with the second step turned on. */
export const boss: Person = { name: "Grace Boss", email: "boss@example.com", password: "correct horse battery" };
/** What the app on their phone has. */
export const KEY = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

/** On the login page: the password, then the code. */
export async function signInAsStaff(page: Page) {
  await signIn(page, boss);
  await expect(page).toHaveURL(/second-step/);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Six digits").fill(codeFor(KEY));
  await page.getByRole("button", { name: "Sign in" }).click();
}
