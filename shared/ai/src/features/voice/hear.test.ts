import { beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { elevenLabs, openAi, own, type Listener } from "../../server/listen.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { limitsOf } from "../usage/limits.ts";
import { hold, settle } from "../usage/store.server.ts";
import { usage, windows } from "../usage/tables.server.ts";
import { hear } from "./hear.server.ts";
import { MOST } from "./limits.ts";
import { locales } from "../../words/locales.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  await db.delete(user);
  await db.delete(usage);
  await db.delete(windows);
  await db.insert(user).values({ id: "ada", name: "ada", email: "ada@example.com" });
});

const says = (text: string, seconds?: number): Listener => ({
  id: "ear",
  price: 0.36,
  hear: () => Promise.resolve({ text, seconds }),
});
const recording = (bytes = 7500, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/voice", {
    method: "POST",
    headers: {
      "content-type": "audio/webm;codecs=opus",
      "content-length": String(bytes),
      ...headers,
    },
    body: new Uint8Array(Math.min(bytes, 7500)),
  });
const ask = async (service: Listener | undefined, request = recording()) => {
  const response = await hear(db, "ada", request, service);
  return [response.status, (await response.json()) as unknown];
};
const spent = async () => (await db.select().from(windows)).map((w) => [w.held, w.used]);

test("the words come back, and the seconds are paid", async () => {
  expect(await ask(says(" Hello there. ", 10))).toEqual([200, { text: "Hello there." }]);
  // Ten seconds at 36 cents an hour are a tenth of a cent.
  expect(await spent()).toEqual((await limitsOf(db, "ada")).map(() => [0, DOLLAR / 1000]));
  expect(await db.select({ model: usage.model, cost: usage.cost }).from(usage)).toEqual([
    { model: "ear", cost: DOLLAR / 1000 },
  ]);
});

test("a service that doesn't say how long it was is paid for the longest it can be", async () => {
  await ask(says("Hello."));
  expect(await spent()).toEqual((await limitsOf(db, "ada")).map(() => [0, DOLLAR / 1000]));
});

test("silence is said to be silence", async () => {
  expect(await ask(says(" ", 3))).toEqual([400, { code: "voiceEmpty" }]);
  expect(await ask(says("x"), recording(0))).toEqual([400, { code: "voiceEmpty" }]);
});

test("what is no recording, or too much of one, never reaches the service", async () => {
  const never: Listener = { id: "ear", price: 1, hear: () => Promise.reject(new Error("reached")) };
  const log = spyOn(console, "error").mockImplementation(() => {});
  expect(await ask(never, recording(10, { "content-type": "text/html" }))).toEqual([415, { code: "voiceDown" }]);
  expect(await ask(never, recording(10, { "content-type": "constructor" }))).toEqual([415, { code: "voiceDown" }]);
  expect(await ask(never, recording(MOST + 1))).toEqual([413, { code: "voiceLong" }]);
  expect(await ask(undefined)).toEqual([404, { code: "voiceDown" }]);
  expect(log).not.toHaveBeenCalled();
  log.mockRestore();
});

test("a service that fails costs nothing, and its reason stays on the server", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  const down: Listener = {
    id: "ear",
    price: 1,
    hear: () => Promise.reject(new Error("key sk-123 is wrong")),
  };
  expect(await ask(down)).toEqual([502, { code: "voiceDown" }]);
  expect(log).toHaveBeenCalledTimes(1);
  log.mockRestore();
  expect(await spent()).toEqual((await limitsOf(db, "ada")).map(() => [0, 0]));
});

test("somebody whose limit is used up can't speak either", async () => {
  const [first] = await limitsOf(db, "ada");
  const all = await hold(db, "ada", await limitsOf(db, "ada"), first!.most);
  if (all.ok) await db.transaction((tx) => settle(tx, all.id, first!.most));
  expect(await ask(says("Hello.", 1))).toEqual([429, { code: "limit" }]);
});

test("each service gets the fields it knows, and a file it can recognise", async () => {
  const got: Record<string, unknown>[] = [];
  using server = Bun.serve({
    port: 0,
    async fetch(request) {
      const form = await request.formData();
      const file = form.get("file") as File;
      const fields = [...form].filter(([name]) => name !== "file").map(([name, value]) => `${name}=${value as string}`);
      const key = request.headers.get("xi-api-key") ?? request.headers.get("authorization");
      got.push({
        path: new URL(request.url).pathname,
        key,
        file: `${file.name} ${file.size}`,
        fields,
      });
      return Response.json({
        text: "Hello.",
        audio_duration_secs: 2.5,
        usage: { type: "duration", seconds: 3 },
      });
    },
  });
  const url = server.url.origin;
  const others: string[] = locales.filter((l) => l !== "en");
  const sound = new Blob([new Uint8Array(100)], { type: "audio/mp4" });
  expect(await elevenLabs("k", url).hear(sound, ["en", ...others])).toEqual({ text: "Hello.", seconds: 2.5 });
  expect(await openAi("k", url).hear(sound, ["en", ...others])).toEqual({ text: "Hello.", seconds: 3 });
  expect(await own(url, "whisper").hear(sound, ["en", ...others])).toEqual({ text: "Hello." });
  expect(got).toEqual([
    {
      path: "/speech-to-text",
      key: "k",
      file: "voice.mp4 100",
      fields: [
        "model_id=scribe_v3",
        "language_code=en",
        ...others.map((l) => `secondary_language_codes=${l}`),
        "tag_audio_events=false",
      ],
    },
    {
      path: "/audio/transcriptions",
      key: "Bearer k",
      file: "voice.mp4 100",
      fields: ["model=gpt-transcribe", "languages[]=en", ...others.map((l) => `languages[]=${l}`)],
    },
    { path: "/audio/transcriptions", key: null, file: "voice.mp4 100", fields: ["model=whisper"] },
  ]);
});
