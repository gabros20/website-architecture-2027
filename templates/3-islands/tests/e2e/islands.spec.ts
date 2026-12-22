import { expect, test, type Page } from "@playwright/test";

/** Astro removes the ssr attribute from an island when React has taken it over. */
const ready = (page: Page, name: string) =>
  expect(page.locator(`astro-island[component-export=${name}]`).first()).not.toHaveAttribute("ssr");

test("two islands share one plan, and it survives a reload", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add Track saw" }).scrollIntoViewIfNeeded();
  await expect(page.locator("astro-island:has(button:has-text('Track saw'))")).not.toHaveAttribute("ssr");
  await ready(page, "PlanSummary");
  await page.getByRole("button", { name: "Add Track saw" }).click();
  await page.getByRole("button", { name: "One day more" }).click();
  await expect(page.getByTestId("cost")).toHaveText("€48");
  await page.reload();
  await expect(page.getByTestId("cost")).toHaveText("€48");
});

test("a reservation is checked, sent and confirmed", async ({ page }) => {
  let sent: unknown;
  await page.route("**/api/reservations", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201 });
  });
  await page.goto("/tools/track-saw");
  await page.getByRole("button", { name: "Reserve" }).scrollIntoViewIfNeeded();
  await ready(page, "ReservationForm");
  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(page.getByLabel("Name")).toBeFocused();
  await page.getByLabel("Name").fill("Ada");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Collect on").fill("2099-01-10");
  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(page.getByRole("status")).toContainText("Reserved");
  expect(sent).toEqual({ tool: "track-saw", name: "Ada", email: "ada@example.com", from: "2099-01-10" });
});

test("a failed reservation says so and can be sent again", async ({ page }) => {
  await page.route("**/api/reservations", (route) => route.abort());
  await page.goto("/tools/track-saw");
  await page.getByRole("button", { name: "Reserve" }).scrollIntoViewIfNeeded();
  await ready(page, "ReservationForm");
  await page.getByLabel("Name").fill("Ada");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Collect on").fill("2099-01-10");
  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(page.getByRole("alert")).toContainText("did not go through");
  await expect(page.getByRole("button", { name: "Reserve" })).toBeEnabled();
});
