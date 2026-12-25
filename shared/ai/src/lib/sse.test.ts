import { expect, test } from "bun:test";
import { BEAT, channel, readEvents, sendEvents } from "./sse.ts";

/** Says something, is silent for nine seconds and says something again, on a server that allows one quiet second.
 * Bun looks every four seconds, and when the computer is busy a little later. */
async function afterSilence(every: number) {
  const parts = channel<string>();
  const server = Bun.serve({ port: 0, idleTimeout: 1, fetch: () => sendEvents(parts, every) });
  const heard: string[] = [];
  parts.push("one");
  setTimeout(() => {
    parts.push("two");
    parts.close();
  }, 9_000);
  try {
    for await (const part of readEvents<string>(await fetch(server.url))) heard.push(part);
  } catch {
    heard.push("broken");
  } finally {
    await server.stop(true);
  }
  return heard;
}

test("a long silence does not break the connection, and without the beat it would", async () => {
  const [beating, silent] = await Promise.all([afterSilence(200), afterSilence(60_000)]);
  expect(beating).toEqual(["one", "two"]);
  expect(silent).not.toContain("two");
  // The default of Bun is ten seconds.
  expect(BEAT).toBeLessThan(10_000);
});
