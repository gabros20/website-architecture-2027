import { beforeAll, expect, spyOn, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import * as acting from "../account/acting.server.ts";
import { user } from "../account/tables.server.ts";
import { authOptions } from "../../server/auth-options.server.ts";
import { NewKey } from "./input.ts";
import { createKey, deleteKey, KEYS, keysOf, personOf } from "./store.server.ts";
import { apiKeys } from "./tables.server.ts";

let db: Db;
let [ada, eve] = ["", ""];

beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values([
    { id: "ada", name: "Ada", email: "ada@example.com" },
    { id: "eve", name: "Eve", email: "eve@example.com" },
  ]);
  ada = await createKey(db, "ada", { name: "My script", may: "write" });
  eve = await createKey(db, "eve", { name: "Hers", may: "read" });
});

const who = (authorization?: string, needs: "read" | "write" = "read") =>
  personOf(db, new Request("https://site.example/", { headers: authorization ? { authorization } : {} }), needs);

test("a key is its person, and the table holds none", async () => {
  expect([await who(`Bearer ${ada}`), await who(`Bearer ${eve}`)]).toEqual(["ada", "eve"]);
  expect(JSON.stringify(await db.select().from(apiKeys))).not.toContain(ada.slice(5));
  expect(Object.keys((await keysOf(db, "ada"))[0]!)).toEqual([
    "id",
    "name",
    "may",
    "createdAt",
    "endsAt",
    "usedAt",
    "isOver",
  ]);
});

test("nothing else opens anything", async () => {
  for (const wrong of [undefined, "", "Bearer ", ada, `Basic ${ada}`, "Bearer site_wrong", `Bearer ${ada}x`])
    expect(await who(wrong)).toBeNull();
});

test("a key that only reads can't write, and one that is over does nothing", async () => {
  expect(await Promise.all([`Bearer ${ada}`, `Bearer ${eve}`].map((key) => who(key, "write")))).toEqual(["ada", null]);
  const over = await createKey(db, "eve", { name: "Old", may: "write", days: -1 });
  expect([await who(`Bearer ${over}`), await who(`Bearer ${over}`, "write")]).toEqual([null, null]);
});

test("it says when it was used, and writes that down once an hour", async () => {
  const used = async () => (await keysOf(db, "ada"))[0]!.usedAt;
  await who(`Bearer ${ada}`);
  const first = await used();
  expect(first!.getTime()).toBeGreaterThan(Date.now() - 60_000);
  await who(`Bearer ${ada}`);
  expect(await used()).toEqual(first);
  await db
    .update(apiKeys)
    .set({ usedAt: new Date(0) })
    .where(eq(apiKeys.userId, "ada"));
  await who(`Bearer ${ada}`);
  expect((await used())!.getTime()).toBeGreaterThan(Date.now() - 60_000);
});

test("a key stops when its person has to, and works again with them", async () => {
  const may = spyOn(acting, "mayAct").mockResolvedValue(false);
  expect(await who(`Bearer ${ada}`)).toBeNull();
  expect(may).toHaveBeenCalledWith(db, "ada");
  may.mockRestore();
  expect(await who(`Bearer ${ada}`)).toBe("ada");
});

test("whoever gets their account back with a link ends every key in it, and nobody else's", async () => {
  await db.insert(user).values({ id: "ben", name: "Ben", email: "ben@example.com" });
  const key = await createKey(db, "ben", { name: "Of a thief", may: "write" });
  const { emailAndPassword } = authOptions(db, { send: () => Promise.resolve() });
  await emailAndPassword.onPasswordReset!({ user: { id: "ben" } } as never);
  expect([await who(`Bearer ${key}`), await who(`Bearer ${ada}`)]).toEqual([null, "ada"]);
});

test("only its person sees and deletes it, and then it opens nothing", async () => {
  const [mine] = await keysOf(db, "ada");
  expect(await deleteKey(db, "eve", mine!.id)).toBe(false);
  expect(await who(`Bearer ${ada}`)).toBe("ada");
  expect(await deleteKey(db, "ada", mine!.id)).toBe(true);
  expect(await who(`Bearer ${ada}`)).toBeNull();
  expect(await keysOf(db, "ada")).toEqual([]);
});

test("twenty are enough, also when two are made at once", async () => {
  await db.insert(user).values({ id: "dan", name: "Dan", email: "dan@example.com" });
  const make = () => createKey(db, "dan", { name: "One", may: "read" });
  await Promise.all(Array.from({ length: KEYS - 1 }, make));
  const last = await Promise.allSettled([make(), make()]);
  expect(last.map((one) => one.status).toSorted()).toEqual(["fulfilled", "rejected"]);
  await expect(make()).rejects.toThrow("tooManyKeys");
});

const asks = (days: unknown) => NewKey.safeParse({ name: "One", may: "read", days }).success;
test("a form can't ask for a key without an end", () => {
  expect(["30", 365, "", "0", "-1", "36500", "Infinity", undefined].map(asks)).toEqual([
    true,
    true,
    ...Array<boolean>(6).fill(false),
  ]);
});
