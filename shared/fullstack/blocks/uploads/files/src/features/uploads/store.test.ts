import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { storeStandIn } from "../../../scripts/store.ts";
import { leave } from "../account/acting.server.ts";
import { user } from "../account/tables.server.ts";
import { answerUpload } from "./answer.server.ts";
import { addressOf, begin, clearUploads, confirm, MOST, remove, removeAllOf, uploadsOf } from "./store.server.ts";
import { uploads } from "./tables.server.ts";

const shop = storeStandIn();
const { kept, is } = shop;
afterAll(() => shop.stop());

const ada = "user:ada";
const png = { type: "image/png" as const, name: "Photo.png" };
let db: Db;
beforeAll(async () => {
  Object.assign(process.env, {
    FILES_ADDRESS: shop.address,
    FILES_REGION: "auto",
    FILES_KEY_ID: "id",
    FILES_KEY: "secret",
  });
  db = await openPglite("memory");
});
beforeEach(async () => {
  Object.assign(is, { down: false, broken: false });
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
  is.broken = true;
  await expect(confirm(db, ada, id)).rejects.toThrow("copy");
  is.broken = false;
  is.down = true;
  const said = await confirm(db, ada, id).catch(String);
  expect(said).toContain("503");
  // The address would open the store for whoever reads the log.
  expect(said).not.toContain("Signature");
  is.down = false;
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
  is.down = true;
  await clearUploads(db).catch(() => {});
  is.down = false;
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

test("the address on our site leads only its owner to the file", async () => {
  const { id } = await add(ada, "hello");
  const answer = await answerUpload(db, { id: "ada" }, id);
  expect(answer.status).toBe(302);
  expect(await (await fetch(answer.headers.get("location")!)).text()).toBe("hello");
  const said = await Promise.all([
    answerUpload(db, null, id),
    answerUpload(db, { id: "eve" }, id),
    answerUpload(db, { id: "ada" }, "../secret"),
  ]);
  expect(said.map(({ status }) => status)).toEqual([401, 404, 404]);
});

test("what was confirmed once stays as it is, also when a second confirming is still at work", async () => {
  const { id, url } = await begin(db, ada, { ...png, size: 5 });
  await send(url, "first");
  // The first look at the store hangs, until the second confirming is through or has to wait for the first.
  const [looked, held] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
  let looks = 0;
  is.slow = () => {
    looked.resolve();
    return looks++ ? Promise.resolve() : Promise.race([held.promise, Bun.sleep(300)]);
  };
  const slow = confirm(db, ada, id);
  await looked.promise;
  const replaced = confirm(db, ada, id).then(async (done) => {
    await send(url, "other");
    held.resolve();
    return done;
  });
  expect(await Promise.all([slow, replaced])).toEqual([true, true]);
  is.slow = () => Promise.resolve();
  expect(await (await fetch((await addressOf(db, ada, id))!)).text()).toBe("first");
});
