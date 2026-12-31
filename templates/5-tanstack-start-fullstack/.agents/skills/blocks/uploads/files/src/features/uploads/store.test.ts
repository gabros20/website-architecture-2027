import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { leave } from "../account/acting.server.ts";
import { user } from "../account/tables.server.ts";
import { addressOf, begin, clearUploads, confirm, MOST, remove, removeAllOf, uploadsOf } from "./store.server.ts";
import { uploads } from "./tables.server.ts";

/** A store like S3, in this process: it keeps what a signed address allows. */
const kept = new Map<string, { body: string; type: string }>();
let isDown = false;
let isBroken = false;
const mark = (body: string) => `"${Bun.hash(body)}"`;
const shop = Bun.serve({
  port: 0,
  async fetch(request) {
    const { pathname, searchParams } = new URL(request.url);
    if (isDown || !searchParams.get("X-Amz-Signature")) return new Response(null, { status: isDown ? 503 : 403 });
    const from = request.headers.get("x-amz-copy-source");
    const file = kept.get(from ?? pathname);
    if (request.method === "PUT" && from) {
      if (!file) return new Response(null, { status: 404 });
      if (request.headers.get("x-amz-copy-source-if-match") !== mark(file.body))
        return new Response(null, { status: 412 });
      if (isBroken) return new Response("<Error><Code>InternalError</Code></Error>");
      kept.set(pathname, file);
      return new Response("<CopyObjectResult/>");
    }
    if (request.method === "PUT") {
      kept.set(pathname, { body: await request.text(), type: request.headers.get("content-type")! });
      return new Response();
    }
    if (request.method === "DELETE") return new Response(null, { status: kept.delete(pathname) ? 204 : 404 });
    if (!file) return new Response(null, { status: 404 });
    const headers = { "content-type": file.type, etag: mark(file.body) };
    return new Response(file.body, { headers });
  },
});
afterAll(() => shop.stop(true));

const ada = "user:ada";
const png = { type: "image/png" as const, name: "Photo.png" };
let db: Db;
beforeAll(async () => {
  Object.assign(process.env, {
    FILES_ADDRESS: `http://localhost:${shop.port}/bucket`,
    FILES_REGION: "auto",
    FILES_KEY_ID: "id",
    FILES_KEY: "secret",
  });
  db = await openPglite("memory");
});
beforeEach(async () => {
  [isDown, isBroken] = [false, false];
  kept.clear();
  await db.delete(uploads);
});

const send = (url: string, body: string, type = "image/png") =>
  fetch(url, { method: "PUT", headers: { "content-type": type }, body });
/** The whole way of one file. */
async function add(owner: string, body: string) {
  const { id, url } = await begin(db, owner, { ...png, size: body.length });
  await send(url, body);
  expect(await confirm(db, owner, id)).toBe(true);
  return { id, url };
}
const later = (minutes: number) =>
  db.update(uploads).set({
    due: sql`${uploads.due} - ${minutes} * interval '1 minute'`,
    createdAt: sql`${uploads.createdAt} - ${minutes} * interval '1 minute'`,
  });

test("a file is there after it was sent and confirmed, and only for its owner", async () => {
  const { id, url } = await begin(db, ada, { ...png, size: 5 });
  expect([await confirm(db, ada, id), await uploadsOf(db, ada), await addressOf(db, ada, id)]).toEqual([
    false,
    [],
    null,
  ]);
  await send(url, "hello");
  expect(await confirm(db, "user:eve", id)).toBe(false);
  expect(await confirm(db, ada, id)).toBe(true);
  // Twice, because the first answer got lost.
  expect(await confirm(db, ada, id)).toBe(true);
  expect((await uploadsOf(db, ada)).map(({ name, size }) => [name, size])).toEqual([["Photo.png", 5]]);
  expect(await (await fetch((await addressOf(db, ada, id))!)).text()).toBe("hello");
  expect([
    await uploadsOf(db, "user:eve"),
    await addressOf(db, "user:eve", id),
    await remove(db, "user:eve", id),
  ]).toEqual([[], null, false]);
});

test("the address of the upload can't change a file that is confirmed", async () => {
  const { id, url } = await add(ada, "hello");
  await send(url, "HELLO");
  expect(await (await fetch((await addressOf(db, ada, id))!)).text()).toBe("hello");
  // What was sent afterwards goes as well.
  await later(20);
  await clearUploads(db);
  expect([...kept.keys()]).toEqual([`/bucket/kept/${id}`]);
});

test("something else than what was announced is not taken", async () => {
  const long = await begin(db, ada, { ...png, size: 3 });
  await send(long.url, "longer");
  expect(await confirm(db, ada, long.id)).toBe(false);
  const page = await begin(db, ada, { ...png, size: 5 });
  await send(page.url, "<svg>", "image/svg+xml");
  expect(await confirm(db, ada, page.id)).toBe(false);
});

test("when the store is away or a copy breaks off, the next try goes on", async () => {
  const { id, url } = await begin(db, ada, { ...png, size: 5 });
  await send(url, "hello");
  isBroken = true;
  await expect(confirm(db, ada, id)).rejects.toThrow("copy");
  isBroken = false;
  isDown = true;
  const said = await confirm(db, ada, id).catch(String);
  expect(said).toContain("503");
  // The address would open the store for whoever reads the log.
  expect(said).not.toContain("Signature");
  isDown = false;
  expect(await confirm(db, ada, id)).toBe(true);
});

test("what nobody finished, what was removed and what belonged to an account goes from the store too", async () => {
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
  const open = await begin(db, "user:ben", { ...png, size: 5 });
  await send(open.url, "hello");
  const [first, second] = [await add(ada, "first"), await add(ada, "second")];
  const bens = await add("user:ben", "bens");
  expect(await remove(db, ada, first.id)).toBe(true);
  expect(await addressOf(db, ada, first.id)).toBeNull();
  await leave(db, "ada");
  expect(await uploadsOf(db, ada)).toEqual([]);

  // The address of an upload still works for some minutes, so nothing is deleted before that.
  await clearUploads(db);
  expect(kept.has(`/bucket/kept/${second.id}`)).toBe(true);
  await later(20);
  // The store is away. Nothing is forgotten.
  isDown = true;
  await clearUploads(db).catch(() => {});
  isDown = false;
  expect(await db.$count(uploads, eq(uploads.owner, ada))).toBe(2);
  await later(20);
  await clearUploads(db);
  expect([...kept.keys()].toSorted()).toEqual([`/bucket/kept/${bens.id}`, `/bucket/new/${open.id}`].toSorted());
  await later(24 * 60);
  await clearUploads(db);
  expect(await confirm(db, "user:ben", open.id)).toBe(false);
  await later(20);
  await clearUploads(db);
  expect([...kept.keys()]).toEqual([`/bucket/kept/${bens.id}`]);
  expect((await db.select().from(uploads)).map(({ id }) => id)).toEqual([bens.id]);
});

test("an owner has so much room, and what isn't finished counts too", async () => {
  await db.insert(uploads).values({ owner: ada, name: "big", type: "image/png", size: MOST - 4, state: "kept" });
  await expect(begin(db, ada, { ...png, size: 5 })).rejects.toThrow("uploadsFull");
  await begin(db, ada, { ...png, size: 4 });
  await expect(begin(db, ada, { ...png, size: 1 })).rejects.toThrow("uploadsFull");
  await begin(db, "user:eve", { ...png, size: 5 });
  await removeAllOf(db, ada);
  // Still in the store, and it can't be used to fill it without an end.
  await expect(begin(db, ada, { ...png, size: 5 })).rejects.toThrow("uploadsFull");
});
