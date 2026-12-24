import { expect } from "@playwright/test";
import { open, signUp, test } from "./person.ts";

/** What the voice of the device was asked to read. The real one would talk while the tests run. */
interface Said {
  said: { text: string; lang: string }[];
  /** Ends what it reads now. */
  end: () => void;
}

test("without a service the device reads the answer, in the language of the text", async ({ page, person }) => {
  await page.addInitScript(() => {
    const said: SpeechSynthesisUtterance[] = [];
    let reading: SpeechSynthesisUtterance[] = [];
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        speak(line: SpeechSynthesisUtterance) {
          said.push(line);
          reading.push(line);
          queueMicrotask(() => line.dispatchEvent(new Event("start")));
        },
        cancel() {
          const all = reading;
          reading = [];
          for (const line of all) line.dispatchEvent(new Event("error"));
        },
      },
    });
    Object.assign(window, {
      said,
      end: () => {
        for (const line of reading.splice(0)) line.dispatchEvent(new Event("end"));
      },
    });
  });
  await open(page, "/sign-in?next=/chat");
  await signUp(page, person);
  await page.getByLabel("Your question").fill("How long does ink dry?");
  await page.getByRole("button", { name: "Send" }).click();
  const aloud = page.getByRole("button", { name: "Read aloud" });
  await aloud.click({ timeout: 15_000 });
  const quiet = page.getByRole("button", { name: "Stop reading" });
  await expect(quiet).toBeFocused();
  const lines = await page.evaluate(() => (window as unknown as Said).said.map(({ text, lang }) => ({ text, lang })));
  expect(lines[0]).toEqual({ text: "You wrote: “How long does ink dry?”", lang: "en" });
  expect(lines.length).toBeGreaterThan(3);
  await page.evaluate(() => (window as unknown as Said).end());
  await expect(aloud).toBeVisible();

  // Stopping is no error, and leaving the page is silence too.
  await aloud.click();
  await quiet.click();
  await expect(aloud).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
