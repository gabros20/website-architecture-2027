import { beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { elevenLabsSpeaker, ownSpeaker, type Speaker } from "../../server/speak.server.ts";
import { user } from "../account/tables.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { limitsOf } from "../usage/limits.ts";
import { windows } from "../usage/tables.server.ts";
import { PIECE } from "./limits.ts";
import { cutUp, languageOf } from "./pieces.ts";
import { say } from "./say.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  await db.delete(user);
  await db.delete(windows);
  await db.insert(user).values({ id: "ada", name: "ada", email: "ada@example.com" });
});
const voice: Speaker = {
  id: "voice",
  price: 40,
  say: (text) => Promise.resolve(new TextEncoder().encode(text).buffer),
};
const ask = (body: string, service: Speaker | undefined = voice) =>
  say(
    db,
    "ada",
    new Request("http://localhost", { method: "POST", body, headers: { "content-length": String(body.length) } }),
    service,
  );
const spent = async () => (await db.select().from(windows)).map((w) => [w.held, w.used]);

test("a text comes back as sound, and its letters are paid", async () => {
  const answer = await ask(JSON.stringify({ text: "Hello there" }));
  expect([answer.status, answer.headers.get("content-type"), await answer.text()]).toEqual([
    200,
    "audio/mpeg",
    "Hello there",
  ]);
  // Eleven letters at 40 dollars a million.
  expect(await spent()).toEqual((await limitsOf(db, "ada")).map(() => [0, (11 * 40 * DOLLAR) / 1_000_000]));
});

test("no text, too much text or no service costs nothing", async () => {
  expect((await ask("{}")).status).toBe(400);
  expect((await ask(JSON.stringify({ text: "x".repeat(PIECE + 1) }))).status).toBe(400);
  expect((await ask(JSON.stringify({ text: "x".repeat(PIECE * 9) }))).status).toBe(413);
  expect((await say(db, "ada", new Request("http://localhost", { method: "POST" }), undefined)).status).toBe(404);
  const log = spyOn(console, "error").mockImplementation(() => {});
  const down = { ...voice, say: () => Promise.reject(new Error("key sk-1 is wrong")) };
  const answer = await ask(JSON.stringify({ text: "Hello" }), down);
  log.mockRestore();
  expect([answer.status, await answer.json()]).toEqual([502, { code: "speechDown" }]);
  expect(await spent()).toEqual((await limitsOf(db, "ada")).map(() => [0, 0]));
});

test("each service gets the fields it knows", async () => {
  const got: unknown[] = [];
  using server = Bun.serve({
    port: 0,
    async fetch(request) {
      const { pathname, search } = new URL(request.url);
      const key = request.headers.get("xi-api-key") ?? request.headers.get("authorization");
      got.push([pathname + search, key, await request.json()]);
      return new Response("sound");
    },
  });
  const url = server.url.origin;
  await elevenLabsSpeaker("k", "a/../b", url).say("Szia");
  await ownSpeaker(url, "kokoro", "af_heart", "k").say("Hi");
  expect(got).toEqual([
    ["/text-to-speech/a%2F..%2Fb?output_format=mp3_44100_64", "k", { text: "Szia", model_id: "eleven_v4_turbo" }],
    ["/audio/speech", "Bearer k", { model: "kokoro", voice: "af_heart", input: "Hi", response_format: "mp3" }],
  ]);
});

test("a long text is cut between sentences, and nothing gets lost", () => {
  const text = `${"One sentence is here. ".repeat(40)}Version 3.5 costs 4 euros! ${"word ".repeat(300)}${"x".repeat(900)}`;
  const pieces = cutUp(text, 200);
  expect(Math.max(...pieces.map((p) => p.length))).toBeLessThanOrEqual(200);
  expect(pieces.join("").replace(/\s/g, "")).toBe(text.replace(/\s/g, ""));
  expect(pieces[0]!.endsWith("here.")).toBe(true);
  expect(pieces.some((p) => p.includes("Version 3.5 costs 4 euros!"))).toBe(true);
  expect(cutUp("  ", 200)).toEqual([]);
});

test("the voice fits the text, and the page decides when nobody can tell", () => {
  expect(languageOf("The ink is in the shop, and that is all of it.", "hu")).toBe("en"); // hungarian
  expect(languageOf("42", "en")).toBe("en");
  expect(languageOf("42", "hu")).toBe("hu"); // hungarian
  expect(languageOf("Az a baj, hogy a tinta nem olcsó, és el is fogyott.", "en")).toBe("hu"); // hungarian
});
