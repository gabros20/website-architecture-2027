import { beforeAll, expect, spyOn, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import * as acting from "../account/acting.server.ts";
import { user } from "../account/tables.server.ts";
import { createKey, deleteKey, keysOf, personOf } from "./store.server.ts";
import { apiKeys } from "./tables.server.ts";

let db: Db;
let [ada, eve] = ["", ""];

beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values([
    { id: "ada", name: "Ada", email: "ada@example.com" },
    { id: "eve", name: "Eve", email: "eve@example.com" },
  ]);
  ada = await createKey(db, "ada", "My script");
  eve = await createKey(db, "eve", "Hers");
});

const who = (authorization?: string) =>
  personOf(db, new Request("https://site.example/", { headers: authorization ? { authorization } : {} }));

test("a key is its person, and the table holds none", async () => {
  expect([await who(`Bearer ${ada}`), await who(`Bearer ${eve}`)]).toEqual(["ada", "eve"]);
  expect(JSON.stringify(await db.select().from(apiKeys))).not.toContain(ada.slice(5));
  expect(Object.keys((await keysOf(db, "ada"))[0]!)).toEqual(["id", "name", "createdAt"]);
});

test("nothing else opens anything", async () => {
  for (const wrong of [undefined, "", "Bearer ", ada, `Basic ${ada}`, "Bearer site_wrong", `Bearer ${ada}x`])
    expect(await who(wrong)).toBeNull();
});

test("a key stops when its person has to, and works again with them", async () => {
  const may = spyOn(acting, "mayAct").mockResolvedValue(false);
  expect(await who(`Bearer ${ada}`)).toBeNull();
  expect(may).toHaveBeenCalledWith(db, "ada");
  may.mockRestore();
  expect(await who(`Bearer ${ada}`)).toBe("ada");
});

test("only its person sees and deletes it, and then it opens nothing", async () => {
  const [mine] = await keysOf(db, "ada");
  expect(await deleteKey(db, "eve", mine!.id)).toBe(false);
  expect(await who(`Bearer ${ada}`)).toBe("ada");
  expect(await deleteKey(db, "ada", mine!.id)).toBe(true);
  expect(await who(`Bearer ${ada}`)).toBeNull();
  expect(await keysOf(db, "ada")).toEqual([]);
});
