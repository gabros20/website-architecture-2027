import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { open, signUp, test } from "./person.ts";

/**
 * A microphone that hums. The real one is never asked: a test must not listen to the person at this computer. The page
 * records the hum as it would record a voice, and can say how many microphones are open.
 */
const hum = (page: Page) =>
  page.addInitScript(() => {
    const all: MediaStreamTrack[] = [];
    navigator.mediaDevices.getUserMedia = () => {
      const sound = new AudioContext();
      const out = sound.createMediaStreamDestination();
      const tone = sound.createOscillator();
      tone.connect(out);
      tone.start();
      all.push(...out.stream.getTracks());
      return Promise.resolve(out.stream);
    };
    Object.assign(window, { liveMicrophones: () => all.filter((track) => track.readyState === "live").length });
  });
const microphones = (page: Page) =>
  page.evaluate(() => (window as unknown as { liveMicrophones: () => number }).liveMicrophones());

test("somebody speaks, corrects the words and sends them", async ({ page, person }) => {
  test.setTimeout(40_000);
  await hum(page);
  await open(page, "/sign-in?next=/chat");
  await signUp(page, person);
  const question = page.getByLabel("Your question");
  await question.fill("One thing.");

  await page.getByRole("button", { name: "Dictate" }).click();
  const done = page.getByRole("button", { name: "Done" });
  // The clock goes on with the sound, and on a busy computer the first of it comes late.
  await expect(done).toContainText(/0:(0[2-9]|[1-5]\d)/, { timeout: 15_000 });
  await expect(done).toBeFocused();
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();
  expect(await microphones(page)).toBe(1);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await done.click();
  await expect(question).toHaveValue("One thing. How much is the linocut course?");
  await expect(question).toBeFocused();
  expect(await microphones(page)).toBe(0);

  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("One thing. How much is the linocut course?").last()).toBeVisible();
});

test("a recording can be forgotten, and leaving the page turns the microphone off", async ({ page, person }) => {
  await hum(page);
  let sent = 0;
  page.on("request", (r) => (sent += Number(r.url().endsWith("/api/voice"))));
  await open(page, "/sign-in?next=/chat");
  await signUp(page, person);
  await page.getByRole("button", { name: "Dictate" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Dictate" })).toBeVisible();
  expect(await microphones(page)).toBe(0);

  await page.getByRole("button", { name: "Dictate" }).click();
  await expect(page.getByRole("button", { name: "Done" })).toBeVisible();
  await page.getByRole("link", { name: "Usage" }).click();
  await expect(page.getByRole("heading", { name: "Your usage" })).toBeVisible();
  expect(await microphones(page)).toBe(0);
  expect(sent).toBe(0);
});

test("a blocked microphone is explained", async ({ page, person }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError"));
  });
  await open(page, "/sign-in?next=/chat");
  await signUp(page, person);
  await page.getByRole("button", { name: "Dictate" }).click();
  await expect(page.getByRole("alert").first()).toContainText("The microphone is blocked.");
  await expect(page.getByRole("button", { name: "Dictate" })).toBeEnabled();
});

test("only somebody with an account can send a recording", async ({ page }) => {
  expect((await page.request.post("/api/voice", { data: "x" })).status()).toBe(401);
});
