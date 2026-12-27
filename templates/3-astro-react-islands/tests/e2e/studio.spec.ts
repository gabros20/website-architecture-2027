// The print studio, the example of this template.
import { expect, test, type Page } from "@playwright/test";

/** Astro removes the ssr attribute from an island when React has taken it over. */
const ready = (page: Page, name: string) =>
  expect(page.locator(`astro-island[component-export=${name}]`).first()).not.toHaveAttribute("ssr");

test("two islands share one plan, and it survives a reload", async ({ page }) => {
  await page.goto("/plan");
  await page.getByRole("button", { name: "Add Platen press" }).scrollIntoViewIfNeeded();
  await expect(page.locator("astro-island:has(button:has-text('Platen press'))")).not.toHaveAttribute("ssr");
  await ready(page, "PlanSummary");
  await page.getByRole("button", { name: "Add Platen press" }).click();
  await page.getByRole("button", { name: "One day more" }).click();
  await expect(page.getByTestId("cost")).toHaveText("€96");
  await page.reload();
  await expect(page.getByTestId("cost")).toHaveText("€96");
});

test("a reservation is checked, sent and confirmed", async ({ page }) => {
  let sent: unknown;
  await page.route("**/api/reservations", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201 });
  });
  await page.goto("/tools/platen-press");
  await page.getByRole("button", { name: "Reserve" }).scrollIntoViewIfNeeded();
  await ready(page, "ReservationForm");
  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(page.getByLabel("Name")).toBeFocused();
  await page.getByLabel("Name").fill("Ada");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Collect on").fill("2099-01-10");
  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(page.getByRole("status")).toContainText("Reserved");
  expect(sent).toEqual({ tool: "platen-press", name: "Ada", email: "ada@example.com", from: "2099-01-10" });
});

test("a failed reservation says so and can be sent again", async ({ page }) => {
  await page.route("**/api/reservations", (route) => route.abort());
  await page.goto("/tools/platen-press");
  await page.getByRole("button", { name: "Reserve" }).scrollIntoViewIfNeeded();
  await ready(page, "ReservationForm");
  await page.getByLabel("Name").fill("Ada");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Collect on").fill("2099-01-10");
  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(page.getByRole("alert")).toContainText("didn’t go through");
  await expect(page.getByRole("button", { name: "Reserve" })).toBeEnabled();
});

test("a page without React parts loads no React", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", (r) => r.resourceType() === "script" && scripts.push(new URL(r.url()).pathname));
  await page.goto("/how-lending-works");
  await page.mouse.wheel(0, 5000);
  await page.waitForLoadState("networkidle");
  expect(scripts).toEqual(["/theme.js"]);
});

test("a form sent before React has arrived is not lost, and never ends up in the address", async ({ page }) => {
  await page.route(/\.js(\?|$)/, async (route) => {
    await new Promise((later) => setTimeout(later, 1500));
    await route.continue();
  });
  await page.goto("/tools/cylinder-press", { waitUntil: "commit" });
  await page.getByLabel("Name").fill("Ada Kern");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(page.getByText("Pick the day you want to collect it.")).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue("Ada Kern");
  expect(page.url()).not.toContain("ada");
});

test("a button pressed before React has arrived is not lost", async ({ page }) => {
  await page.route(/\.js(\?|$)/, async (route) => {
    await new Promise((later) => setTimeout(later, 1000));
    await route.continue();
  });
  await page.goto("/plan", { waitUntil: "commit" });
  const add = page.getByRole("button", { name: "Add Platen press" });
  await add.scrollIntoViewIfNeeded();
  await add.click();
  await expect(add).toHaveAttribute("aria-pressed", "true");
});

test("the form is ready before somebody scrolls to it, so a deployment meanwhile can't take it away", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 300 });
  await page.goto("/tools/platen-press");
  await expect(page.getByRole("button", { name: "Reserve" })).not.toBeInViewport();
  await ready(page, "ReservationForm");
});

test("the form speaks Hungarian when something is missing", async ({ page }) => {
  await page.goto("/hu/tools/platen-press");
  const button = page.getByRole("button", { name: "Foglalás" });
  await button.scrollIntoViewIfNeeded();
  await expect(page.locator("astro-island[component-export=ReservationForm]")).not.toHaveAttribute("ssr");
  await button.click();
  await expect(page.getByText("Írd be a neved, hogy tudjuk, kinek adjuk oda.")).toBeVisible();
});

test("one plan for both languages", async ({ page }) => {
  await page.goto("/plan");
  const add = page.getByRole("button", { name: "Add Platen press" });
  await add.scrollIntoViewIfNeeded();
  await expect(page.locator("astro-island:has(button:has-text('Platen press'))")).not.toHaveAttribute("ssr");
  await add.click();
  await expect(page.getByTestId("cost")).toHaveText("€64");
  await page.goto("/hu/plan");
  await page.getByTestId("cost").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("cost")).toHaveText(/^64\s€$/);
});
