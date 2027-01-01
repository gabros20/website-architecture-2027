import { expect, spyOn, test } from "bun:test";
import { startClock } from "./clock.ts";

test("one look that never comes back doesn't stop the clock for good", () => {
  const every = spyOn(globalThis, "setInterval");
  const quiet = spyOn(console, "error").mockImplementation(() => {});
  const at = Date.now();
  const now = spyOn(Date, "now").mockReturnValue(at);
  try {
    let calls = 0;
    startClock(() => {
      calls++;
      return new Promise(() => {});
    });
    const tick = every.mock.calls[0]![0] as () => void;
    clearInterval(every.mock.results[0]!.value as Timer);
    tick();
    now.mockReturnValue(at + 60_000);
    tick();
    expect(calls).toBe(1);
    now.mockReturnValue(at + 6 * 60_000);
    tick();
    expect(calls).toBe(2);
    expect(quiet).toHaveBeenCalledTimes(1);
    // The new one has its own time.
    tick();
    expect(calls).toBe(2);
  } finally {
    for (const one of [every, quiet, now]) one.mockRestore();
  }
});
