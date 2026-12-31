import { beforeAll, expect, mock, spyOn, test } from "bun:test";
import { createHmac } from "node:crypto";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { answerWebhook, signed } from "./http.server.ts";

const KEY = Buffer.from("a secret for tests");
const secret = `whsec_${KEY.toString("base64")}`;
let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});

const fail = () => Promise.reject(new Error("no"));

function event(
  id: string,
  { body = '{"type":"paid"}', sent = '{"type":"paid"}', at = Date.now() / 1000, key = KEY } = {},
) {
  const time = String(Math.floor(at));
  const signature = createHmac("sha256", key).update(`${id}.${time}.${body}`).digest("base64");
  const headers = { "webhook-id": id, "webhook-timestamp": time, "webhook-signature": `v1,b2xk v1,${signature}` };
  return new Request("https://site.example/api/webhook", { method: "POST", headers, body: sent });
}

test("the example of the standard has the right signature", () => {
  const at = Math.floor(Date.now() / 1000);
  const request = event("msg_1", { at });
  expect(signed(request.headers, '{"type":"paid"}', secret)).toBe(true);
});

test("an event counts once, also when two copies arrive together", async () => {
  const work = mock(() => Promise.resolve());
  const answers = await Promise.all(
    [1, 2, 3].map(() => answerWebhook(event("msg_2"), { db, from: "shop", secret, work })),
  );
  expect(answers.map((one) => one.status)).toEqual([204, 204, 204]);
  expect(work).toHaveBeenCalledTimes(1);
});

test("work that fails is tried again", async () => {
  await expect(answerWebhook(event("msg_3"), { db, from: "shop", secret, work: fail })).rejects.toThrow("no");
  const work = mock(() => Promise.resolve());
  await answerWebhook(event("msg_3"), { db, from: "shop", secret, work });
  expect(work).toHaveBeenCalledTimes(1);
});

const status = async (request: Request, more: { secret?: string | undefined } = {}) =>
  (await answerWebhook(request, { db, from: "shop", secret, work: fail, ...more })).status;

test("a changed, old or unsigned event is refused", async () => {
  expect(await status(event("msg_4", { sent: '{"type":"refunded"}' }))).toBe(401);
  expect(await status(event("msg_5", { at: Date.now() / 1000 - 3600 }))).toBe(401);
  expect(await status(new Request("https://site.example", { method: "POST", body: "{}" }))).toBe(401);
});

test("without a secret nobody gets in, not even with a signature made of nothing", async () => {
  const said = spyOn(console, "error").mockImplementation(() => {});
  for (const none of [undefined, "", "whsec_", "whsec_c2hvcnQ="]) {
    const key = Buffer.from((none ?? "").replace("whsec_", ""), "base64");
    expect(await status(event("msg_6", { key }), { secret: none })).toBe(401);
  }
  expect(said).toHaveBeenCalledTimes(4);
  said.mockRestore();
});

test("what is longer than any event isn't read to its end", async () => {
  let read = 0;
  const body = new ReadableStream({
    pull: (to) => (read++ < 100 ? to.enqueue(new Uint8Array(100_000)) : to.close()),
  });
  expect(await status(new Request("https://site.example", { method: "POST", body }))).toBe(413);
  expect(read).toBeLessThan(20);
});

test("two services may use the same id", async () => {
  const work = mock(() => Promise.resolve());
  for (const from of ["shop", "mail"]) await answerWebhook(event("msg_7"), { db, from, secret, work });
  expect(work).toHaveBeenCalledTimes(2);
});
