import { beforeEach, expect, test } from "bun:test";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { authOptions } from "../../server/auth-options.server.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { dismiss, enlist } from "../../../scripts/staff.ts";
import { mayAct } from "../account/acting.server.ts";
import { session, user } from "../account/tables.server.ts";
import { historyOf } from "../history/store.server.ts";
import { noSuspended } from "./no-suspended.server.ts";
import { Search } from "./input.ts";
import { isStaff, people, personPage, restore, suspend } from "./store.server.ts";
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
  await db.update(user).set({ twoFactorEnabled: true });
  await db.insert(staff).values({ id: ids.ada });
});

test("the command says what is missing until somebody can be on the staff, and takes them off again", async () => {
  const email = "BEN@example.com";
  await db.update(user).set({ twoFactorEnabled: false });
  expect(await enlist(db, "nobody@example.com")).toContain("Nobody has an account");
  expect(await enlist(db, email)).toContain("isn't confirmed");
  await db.update(user).set({ emailVerified: true });
  expect(await enlist(db, email)).toContain("no second step");
  await db.update(user).set({ twoFactorEnabled: true });
  expect(await isStaff(db, ids.ben)).toBe(false);
  expect([await enlist(db, email), await enlist(db, email)]).toEqual([null, null]);
  expect([await isStaff(db, ids.ben), await isStaff(db, ids.eve)]).toEqual([true, false]);
  expect(await dismiss(db, email)).toBeNull();
  expect([await isStaff(db, ids.ben), await isStaff(db, ids.ada)]).toEqual([false, true]);
  expect(await dismiss(db, email)).toContain("Nobody on the staff");
});

test("without the second step nobody is staff", async () => {
  await db.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, ids.ada));
  expect(await isStaff(db, ids.ada)).toBe(false);
  expect(await people(db, ids.ada)).toEqual([]);
  expect(await personPage(db, ids.ada, ids.ben)).toBeNull();
  expect(await suspend(db, ids.ada, ids.ben, "spam")).toBe(false);
});

test("only staff see people, and a search takes % as a sign", async () => {
  expect(await isStaff(db, ids.eve)).toBe(false);
  expect(await people(db, ids.eve)).toEqual([]);
  expect(await people(db, ids.ada)).toHaveLength(3);
  expect((await people(db, ids.ada, "BEN@")).map((one) => one.id)).toEqual([ids.ben]);
  expect(await people(db, ids.ada, "%")).toEqual([]);
});

test("a suspended person is out at once and can't come back, until somebody restores them", async () => {
  expect(await suspend(db, ids.ada, ids.ben, "spam")).toBe(true);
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
      await suspend(db, ids.ada, ids.ben, "spam");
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
  expect(await suspend(db, ids.eve, ids.ben, "other")).toBe(false);
  await suspend(db, ids.ada, ids.ben, "spam");
  expect(await restore(db, ids.eve, ids.ben)).toBe(false);
  expect(await suspend(db, ids.ada, ids.ada, "other")).toBe(false);
  expect(await suspend(db, ids.ada, "nobody", "other")).toBe(false);
});

test("what staff did stays when the account is deleted, and two clicks are one act", async () => {
  await Promise.all([suspend(db, ids.ada, ids.ben, "spam"), suspend(db, ids.ada, ids.ben, "spam")]);
  await db.delete(user).where(eq(user.id, ids.ben));
  expect(await historyOf(db, `user:${ids.ben}`)).toMatchObject([{ who: `user:${ids.ada}`, did: "suspend" }]);
});

test("the page of a person tells only staff what happened, and who did it", async () => {
  await suspend(db, ids.ada, ids.ben, "money");
  expect(await personPage(db, ids.eve, ids.ben)).toBeNull();
  expect(await personPage(db, ids.ada, "nobody")).toBeNull();
  expect(await personPage(db, ids.ada, "a\0b")).toBeNull();
  expect(await personPage(db, ids.ada, ids.ben)).toMatchObject({ name: "ben", suspended: "money", isStaff: false });
  await restore(db, ids.ada, ids.ben);
  const { suspended, history } = (await personPage(db, ids.ada, ids.ben))!;
  expect(suspended).toBeNull();
  // The reason is still there when nobody is suspended any more.
  expect(history).toMatchObject([
    { did: "restore", by: "ada", reason: null },
    { did: "suspend", by: "ada", reason: "money" },
  ]);
  await db.insert(staff).values({ id: ids.eve });
  await db.delete(user).where(eq(user.id, ids.ada));
  expect((await personPage(db, ids.eve, ids.ben))!.history[0]!.by).toBeNull();
});

const read = (q: unknown) => Search.parse({ q }).q;
test("a search is text, whatever stands in the address", () => {
  expect([read(123), read(" ben "), read(undefined), read("a\0b"), read("x".repeat(101))]).toEqual([
    "123",
    "ben",
    undefined,
    undefined,
    undefined,
  ]);
});
