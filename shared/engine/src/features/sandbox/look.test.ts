import { afterAll, beforeEach, expect, spyOn, test } from "bun:test";
import type { LanguageModelV4CallOptions } from "@ai-sdk/provider";
import { boxes, BOX_KEY } from "../../../scripts/boxes.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { onOwn } from "../../server/sandbox.server.ts";
import { scripted, type Line } from "../../server/scripted.server.ts";
import { onlyPeople } from "../account/people.ts";
import type { Model } from "../chat/model.ts";
import { DOLLAR } from "../usage/cost.ts";
import { usage } from "../usage/tables.server.ts";
import type { Asker } from "../chat/tool.server.ts";
import { toolsFor } from "./tools.server.ts";

const runner = boxes();
afterAll(() => runner.stop());
const box = onOwn(runner.url, BOX_KEY, "pictures");

/** The beginning of a PNG with this size. Nobody looks at the rest here. */
function png(width: number, height: number, bytes = 100) {
  const all = Buffer.alloc(bytes);
  all.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  all.writeUInt32BE(width, 16);
  all.writeUInt32BE(height, 20);
  return new Uint8Array(all);
}

/** The beginning of a JPEG: a part with nothing in it for us, then the one with its size. */
function jpeg(width: number, height: number) {
  const all = Buffer.alloc(100);
  all.set([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
  all.set([0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255], 20);
  return new Uint8Array(all);
}

let db: Db;
beforeEach(async () => {
  db = await openPglite("memory");
  await onlyPeople(db, "ada");
});
const eyes = (script: (request: LanguageModelV4CallOptions) => Line) => (): Model => ({
  id: "eyes",
  name: "Eyes",
  model: scripted(script),
  price: { input: 1, cached: 1, written: 1, output: 1 },
  output: 1_000,
  window: 100_000,
});
const run = crypto.randomUUID();
async function look(see: (() => Model | undefined) | undefined, path = "page.png", most = DOLLAR) {
  const { look_at } = toolsFor(() => Promise.resolve("pictures"), {
    boxes: (name) => onOwn(runner.url, BOX_KEY, name),
    ...(see && { eyes: see }),
  });
  const limits = [{ key: "ada", most }];
  const asker: Asker = {
    db,
    userId: "ada",
    threadId: crypto.randomUUID(),
    key: `${run}:1`,
    signal: AbortSignal.timeout(5_000),
    purse: { about: run, limits, labels: { agent: "reviewer" } },
  };
  return look_at!.run({ path, question: "Is the button blue?" }, asker);
}

test("the model that sees gets the picture and the question, and the task pays for it", async () => {
  await box.write([{ path: "page.png", content: png(1280, 800) }]);
  let seen: LanguageModelV4CallOptions["prompt"] = [];
  const said = await look(
    eyes(({ prompt }) => {
      seen = prompt;
      return { say: "No, it is red." };
    }),
  );
  expect(said).toBe("No, it is red.");
  expect(seen[1]!.content).toMatchObject([
    { type: "file", mediaType: "image/png" },
    { type: "text", text: "Is the button blue?" },
  ]);
  expect(await db.select().from(usage)).toMatchObject([
    { userId: "ada", about: run, task: "picture", model: "eyes", labels: { agent: "reviewer" } },
  ]);
});

test("what nobody could read costs nothing, and says what to do instead", async () => {
  const never = eyes(() => {
    throw new Error("reached");
  });
  await box.write([
    { path: "long.png", content: png(1280, 9_000) },
    { path: "heavy.png", content: png(100, 100, 5 * 1024 ** 2) },
    { path: "words.png", content: "not a picture" },
    { path: "empty.png", content: "" },
    { path: "page.png", content: png(1280, 800) },
    { path: "wide.jpg", content: jpeg(5000, 10) },
  ]);
  await expect(look(never, "wide.jpg")).rejects.toThrow("5000 × 10 dots");
  await expect(look(never, "long.png")).rejects.toThrow("1280 × 9000 dots");
  await expect(look(never, "heavy.png")).rejects.toThrow("4 MB");
  await expect(look(never, "words.png")).rejects.toThrow("neither a PNG nor a JPEG");
  await expect(look(never, "empty.png")).rejects.toThrow("neither a PNG nor a JPEG");
  await expect(look(never, "gone.png")).rejects.toThrow("no file gone.png");
  await expect(look(() => undefined)).rejects.toThrow("No model here can see");
  await expect(look(never, "page.png", 1)).rejects.toThrow("not enough money");
  expect(await db.select().from(usage)).toEqual([]);
});

test("a model that doesn't answer is no answer", async () => {
  await box.write([{ path: "page.png", content: png(1280, 800) }]);
  const log = spyOn(console, "error").mockImplementation(() => {});
  await expect(look(eyes(() => ({ down: true })))).rejects.toThrow("doesn't answer");
  log.mockRestore();
});

test("without a model the script says so", async () => {
  await box.write([{ path: "page.png", content: png(1280, 800) }]);
  expect(await look(undefined)).toBe("No model is connected yet, so nobody could read this.");
});
