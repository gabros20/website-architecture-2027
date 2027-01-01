import { beforeEach, expect, test } from "bun:test";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { authOptions } from "../../server/auth-options.server.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { mayAct } from "../account/acting.server.ts";
import { session, user } from "../account/tables.server.ts";
import { historyOf } from "../history/store.server.ts";
import { noSuspended } from "./no-suspended.server.ts";
import { isStaff, people, restore, suspend } from "./store.server.ts";
import { staff } from "./tables.server.ts";

const password = "correct horse battery";
let db: Db;
let ids: Record<"ada" | "ben" | "eve", string>;

const login = () => betterAuth({ ...authOptions(db), plugins: [noSuspended()], logger: { disabled: true } });
const signIn = (name: string) => login().api.signInEmail({ body: { email: `${name}@example.com`, password } });

const join = async (name: string) =>
  (await login().api.signUpEmail({ body: { name, email: `${name}@example.com`, password } })).user.id;

beforeEach(async () => {
  db = await openPglite("memory");
  ids = { ada: await join("ada"), ben: await join("ben"), eve: await join("eve") };
  await db.insert(staff).values({ id: ids.ada });
});

test("only staff see people, and a search takes % as a sign", async () => {
  expect(await isStaff(db, ids.eve)).toBe(false);
  expect(await people(db, ids.eve)).toEqual([]);
  expect(await people(db, ids.ada)).toHaveLength(3);
  expect((await people(db, ids.ada, "BEN@")).map((one) => one.id)).toEqual([ids.ben]);
  expect(await people(db, ids.ada, "%")).toEqual([]);
});

test("a suspended person is out at once and can't come back, until somebody restores them", async () => {
  expect(await suspend(db, ids.ada, ids.ben, "Spam")).toBe(true);
  expect(await db.$count(session, eq(session.userId, ids.ben))).toBe(0);
  await expect(signIn("ben")).rejects.toMatchObject({ body: { code: "suspended" } });
  expect((await signIn("eve")).user.id).toBe(ids.eve);
  // What works in their name without a login asks this.
  expect([await mayAct(db, ids.ben), await mayAct(db, ids.eve)]).toEqual([false, true]);
  expect(await restore(db, ids.ada, ids.ben)).toBe(true);
  expect((await signIn("ben")).user.id).toBe(ids.ben);
  expect(await mayAct(db, ids.ben)).toBe(true);
});

test("a login that was asked before somebody is suspended, and written after it, opens nothing", async () => {
  const options = authOptions(db);
  const between = {
    ...options.databaseHooks.session.create,
    async before() {
      await suspend(db, ids.ada, ids.ben, "Spam");
    },
  };
  const auth = betterAuth({
    ...options,
    databaseHooks: { ...options.databaseHooks, session: { create: between } },
    plugins: [noSuspended()],
  });
  await auth.api.signInEmail({ body: { email: "ben@example.com", password } });
  expect(await db.$count(session, eq(session.userId, ids.ben))).toBe(0);
});

test("nobody else can suspend or restore, and staff can't be suspended", async () => {
  expect(await suspend(db, ids.eve, ids.ben, "Envy")).toBe(false);
  await suspend(db, ids.ada, ids.ben, "Spam");
  expect(await restore(db, ids.eve, ids.ben)).toBe(false);
  expect(await suspend(db, ids.ada, ids.ada, "By mistake")).toBe(false);
  expect(await suspend(db, ids.ada, "nobody", "By mistake")).toBe(false);
});

test("what staff did stays when the account is deleted, and two clicks are one act", async () => {
  await Promise.all([suspend(db, ids.ada, ids.ben, "Spam"), suspend(db, ids.ada, ids.ben, "Spam")]);
  await db.delete(user).where(eq(user.id, ids.ben));
  expect(await historyOf(db, `user:${ids.ben}`)).toMatchObject([{ who: `user:${ids.ada}`, did: "suspend" }]);
});
