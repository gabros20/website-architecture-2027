import { beforeAll, beforeEach, expect, test } from "bun:test";
import { and, eq, lt, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { oldSpent } from "./keep.server.ts";
import {
  end,
  give,
  giveBack,
  has,
  idOf,
  known,
  left,
  may,
  me,
  newCode,
  ownerOf,
  pass,
  since,
  spend,
  under,
} from "./store.server.ts";
import { access, credits, spent } from "./tables.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  for (const table of [access, credits, spent]) await db.delete(table);
});
const [ada, ben] = ["user:ada", "user:ben"];
const id = () => crypto.randomUUID();
const days = (n: number) => new Date(Date.now() + n * 86_400_000);
/** As if so many days had gone by. */
async function go(n: number) {
  const back = sql`interval '1 day' * ${n}`;
  await db.update(access).set({ starts: sql`${access.starts} - ${back}`, ends: sql`${access.ends} - ${back}` });
  await db.update(credits).set({ starts: sql`${credits.starts} - ${back}`, ends: sql`${credits.ends} - ${back}` });
  await db.update(spent).set({ createdAt: sql`${spent.createdAt} - ${back}` });
}
const can = (who: string, what: string, at?: Date) => has(db, [who], what, at);

test("something bought once stays for good, also when the news of it comes twice", async () => {
  for (let n = 0; n < 2; n++) await give(db, "stripe:cs_1", ada, { access: ["course:astro"] });
  await go(900);
  expect([await can(ada, "course:astro"), await can(ben, "course:astro")]).toEqual([true, false]);
  expect(await db.$count(access)).toBe(1);
  const query = db.select({ yes: may(db, me("ada"), sql`${"course:"} || ${"astro"}`) }).from(sql`(select 1) one`);
  expect(await query).toEqual([{ yes: true }]);
});

test("money that goes back ends what this purchase gave, and nothing else", async () => {
  await give(db, "stripe:cs_1", ada, { access: ["course:astro"] });
  await give(db, "stripe:cs_2", ada, { access: ["course:astro", "course:css"], credits: { picture: 10 } });
  await go(3);
  for (let n = 0; n < 2; n++) await end(db, "stripe:cs_2", "Refunded", { undo: true });
  expect([await can(ada, "course:astro"), await can(ada, "course:css")]).toEqual([true, false]);
  expect(await can(ada, "course:css", days(-1))).toBe(false);
  expect(await left(db, ada, "picture")).toBe(0);
});

test("a membership ends when nobody pays, and a break stays visible", async () => {
  await give(db, "stripe:sub_1", ada, { access: ["plan:member"], ends: days(33) });
  await go(30);
  await give(db, "stripe:sub_1", ada, { access: ["plan:member"], ends: days(33) });
  await go(34);
  expect(await can(ada, "plan:member")).toBe(false);
  await go(10);
  await give(db, "stripe:sub_1", ada, { access: ["plan:member"], ends: days(33) });
  // 74 days after the beginning. The issue of day 70 came out in the break.
  await go(1);
  expect([
    await can(ada, "plan:member"),
    await can(ada, "plan:member", days(-5)),
    await can(ada, "plan:member", days(-20)),
  ]).toEqual([true, false, true]);
  expect(await db.$count(access)).toBe(2);
});

test("the card fails, access ends, and a week later it is paid again", async () => {
  await give(db, "stripe:sub_1", ada, { access: ["plan:pro"], ends: days(33) });
  await go(5);
  await end(db, "stripe:sub_1", "Not paid");
  expect(await can(ada, "plan:pro")).toBe(false);
  expect(await can(ada, "plan:pro", days(-2))).toBe(true);
  await go(7);
  // The same news a week later doesn't make the time in between theirs.
  await end(db, "stripe:sub_1", "Not paid");
  expect(await can(ada, "plan:pro", days(-3))).toBe(false);
  await give(db, "stripe:sub_1", ada, { access: ["plan:pro"], ends: days(33) });
  expect(await can(ada, "plan:pro")).toBe(true);
  // An end in the past gives nothing, however often it is said.
  for (let n = 0; n < 3; n++) await give(db, "stripe:sub_1", ada, { access: ["plan:pro"], ends: days(-1) });
  expect([await can(ada, "plan:pro"), await db.$count(access)]).toEqual([false, 2]);
});

test("after a change to the small plan, the large one is over", async () => {
  await give(db, "stripe:sub_1", ada, {
    access: ["plan:pro", "plan:member"],
    credits: { picture: 50 },
    ends: days(33),
  });
  const picture = id();
  await spend(db, { id: picture, owner: ada, kind: "picture", amount: 5 }, null);
  await give(db, "stripe:sub_1", ada, { access: ["plan:member"], ends: days(63) });
  expect([await can(ada, "plan:pro"), await can(ada, "plan:member")]).toEqual([false, true]);
  await giveBack(db, picture);
  expect(await left(db, ada, "picture")).toBe(0);
});

test("paid now and open later, and it never opens when the money went back before", async () => {
  for (const source of ["stripe:cs_1", "stripe:cs_2"])
    for (let n = 0; n < 2; n++)
      await give(db, source, source === "stripe:cs_1" ? ada : ben, { access: ["course:astro"], starts: days(40) });
  expect([await db.$count(access), await can(ada, "course:astro")]).toEqual([2, false]);
  await end(db, "stripe:cs_2", "Refunded", { undo: true });
  await go(41);
  expect([await can(ada, "course:astro"), await can(ben, "course:astro")]).toEqual([true, false]);
});

test("each person has a calendar of their own for lessons that open one after the other", async () => {
  await give(db, "stripe:cs_1", ada, { access: ["course:astro"] });
  await go(10);
  await give(db, "stripe:cs_2", ben, { access: ["course:astro"] });
  const age = async (who: string) =>
    Math.round((Date.now() - (await since(db, [who], "course:astro"))!.getTime()) / 86_400_000);
  expect([await age(ada), await age(ben)]).toEqual([10, 0]);
  expect(await since(db, ["user:eve"], "course:astro")).toBeNull();
});

test("credits that end first go first, a second click takes nothing, and a failed picture costs nothing", async () => {
  await give(db, "stripe:cs_1", ada, { credits: { picture: 100 } });
  await give(db, "stripe:sub_1/2027-01", ada, { credits: { picture: 20 }, ends: days(30) });
  const one = id();
  expect(await spend(db, { id: one, owner: ada, kind: "picture", amount: 25 }, null)).toBe(true);
  expect(await spend(db, { id: one, owner: ada, kind: "picture", amount: 25 }, null)).toBe(false);
  expect(await left(db, ada, "picture")).toBe(95);
  for (let n = 0; n < 2; n++) await giveBack(db, one);
  expect(await left(db, ada, "picture")).toBe(120);
  await spend(db, { id: id(), owner: ada, kind: "picture", amount: 15 }, null);
  await go(31);
  expect(await left(db, ada, "picture")).toBe(100);
  await expect(spend(db, { id: id(), owner: ada, kind: "picture", amount: 101 }, null)).rejects.toThrow("credits");
  expect(await left(db, ada, "picture")).toBe(100);
});

test("a long answer gives back what it didn't need, and nobody makes credits out of nothing", async () => {
  await give(db, "stripe:cs_1", ada, { credits: { minute: 10 } });
  const call = id();
  await spend(db, { id: call, owner: ada, kind: "minute", amount: 8 }, null);
  // Three were needed. The news of it can come twice.
  for (let n = 0; n < 2; n++) await giveBack(db, call, { used: 3 });
  expect(await left(db, ada, "minute")).toBe(7);
  // More than there were isn't taken afterwards.
  await giveBack(db, call, { used: 9 });
  expect(await left(db, ada, "minute")).toBe(7);
  for (const amount of [-5, 0, 0.5, NaN, Infinity])
    await expect(spend(db, { id: id(), owner: ada, kind: "minute", amount }, null)).rejects.toThrow("Not a number");
  for (const used of [-5, 0.5, NaN, Infinity])
    await expect(giveBack(db, call, { used })).rejects.toThrow("Not a number");
  // It was all for nothing, and may be tried again.
  await giveBack(db, call);
  expect(await left(db, ada, "minute")).toBe(10);
  expect(await spend(db, { id: call, owner: ada, kind: "minute" }, null)).toBe(true);
});

test("one id is one click, whatever else it names, and its work happens once", async () => {
  await give(db, "stripe:cs_1", ada, { credits: { picture: 5, film: 5 } });
  await give(db, "stripe:cs_2", ben, { credits: { picture: 5 } });
  const [one, done] = [id(), [] as string[]];
  const work = (_: Db, source: string) => Promise.resolve(done.push(source));
  expect(await spend(db, { id: one, owner: ada, kind: "picture", amount: 2 }, work)).toBe(true);
  expect([
    await spend(db, { id: one, owner: ada, kind: "film" }, work),
    await spend(db, { id: one, owner: ben, kind: "picture" }, work),
  ]).toEqual([false, false]);
  expect([done, await left(db, ada, "film"), await left(db, ben, "picture")]).toEqual([["stripe:cs_1"], 5, 5]);
});

test("credits for tomorrow can't be spent today", async () => {
  await give(db, "stripe:sub_1/2", ada, { credits: { picture: 5 }, starts: days(1), ends: days(31) });
  expect(await left(db, ada, "picture")).toBe(0);
  await expect(spend(db, { id: id(), owner: ada, kind: "picture" }, null)).rejects.toThrow("credits");
  await go(2);
  expect(await left(db, ada, "picture")).toBe(5);
});

test("a seat can be given back after a year, and what can't come back is forgotten", async () => {
  const [seat, picture] = [id(), id()];
  await give(db, "stripe:sub_1", "team:4", { credits: { seat: 1 }, ends: days(30) });
  await give(db, "stripe:sub_1/2027-01", "team:4", { credits: { picture: 1 }, ends: days(30) });
  await spend(db, { id: seat, owner: "team:4", kind: "seat" }, null);
  await spend(db, { id: picture, owner: "team:4", kind: "picture" }, null);
  const rows = async () => {
    const old = lt(oldSpent.column, sql`now() - interval '1 day' * ${oldSpent.days}`);
    await db.delete(spent).where(and(old, oldSpent.only));
    return (await db.select({ id: spent.id }).from(spent)).map((row) => row.id).toSorted();
  };
  await go(100);
  expect(await rows()).toHaveLength(2);
  await give(db, "stripe:sub_1", "team:4", { credits: { seat: 1 }, ends: days(30) });
  await go(265);
  await give(db, "stripe:sub_1", "team:4", { credits: { seat: 1 }, ends: days(30) });
  expect(await rows()).toEqual([seat]);
  await giveBack(db, seat);
  expect(await left(db, "team:4", "seat")).toBe(1);
});

test("a film to rent: 48 hours from the first look, and what the shop says every day doesn't end it", async () => {
  const bought = { credits: { "rent:film": 1 }, ends: days(30) };
  await give(db, "stripe:cs_1", ada, bought);
  const play = () =>
    spend(db, { id: id(), owner: ada, kind: "rent:film" }, (tx, source) =>
      give(tx, `${source}/film:7`, ada, { access: ["film:7"], ends: days(2) }),
    );
  await go(20);
  await play();
  await expect(play()).rejects.toThrow("credits");
  await give(db, "stripe:cs_1", ada, { ...bought, ends: days(10) });
  expect(await can(ada, "film:7")).toBe(true);
  await end(db, "stripe:cs_1", "Refunded", { undo: true });
  expect(await can(ada, "film:7")).toBe(false);
  // Another purchase whose name begins the same has nothing to do with it.
  await give(db, "stripe:cs_10", ben, { access: ["film:7"] });
  await end(db, "stripe:cs_1", "Refunded", { undo: true });
  expect(await can(ben, "film:7")).toBe(true);
});

test("a gift belongs to a code until somebody opens it, and money that goes back still finds it", async () => {
  const code = newCode();
  await give(db, "stripe:cs_1", ownerOf(code), { access: ["course:astro"], credits: { picture: 10 } });
  expect(JSON.stringify(await db.select().from(access))).not.toContain(code);
  expect(await pass(db, ownerOf("wrong"), ben)).toBe(false);
  expect(await pass(db, ownerOf(code), ben)).toBe(true);
  expect(await pass(db, ownerOf(code), ada)).toBe(false);
  // The next news about it still names the code.
  await give(db, "stripe:cs_1", ownerOf(code), { access: ["course:astro", "course:css"], credits: { picture: 10 } });
  expect([await can(ben, "course:astro"), await can(ben, "course:css"), await left(db, ben, "picture")]).toEqual([
    true,
    true,
    10,
  ]);
  await end(db, "stripe:cs_1", "Refunded", { undo: true });
  expect(await can(ben, "course:astro")).toBe(false);
});

test("a subscription as a gift comes back after a break to the one who opened it", async () => {
  const owner = ownerOf(newCode());
  await give(db, "stripe:sub_1", owner, { access: ["plan:member"], ends: days(30) });
  await pass(db, owner, ben);
  await go(60);
  await give(db, "stripe:sub_1", owner, { access: ["plan:member"], ends: days(30) });
  expect(await can(ben, "plan:member")).toBe(true);
});

test("a code of a campaign: a free month, for as many as you say and once for each person", async () => {
  await give(db, "campaign:launch", ownerOf("LAUNCH"), { credits: { month: 2 }, ends: days(30) });
  const redeem = (who: string) =>
    spend(db, { id: idOf(`launch/${who}`), owner: ownerOf("LAUNCH"), kind: "month" }, (tx, source) =>
      give(tx, `${source}/${who}`, `user:${who}`, { access: ["plan:pro"], ends: days(31) }),
    );
  expect([await redeem("ada"), await redeem("ada"), await redeem("ben")]).toEqual([true, false, true]);
  await expect(redeem("eve")).rejects.toThrow("credits");
  expect([await can(ada, "plan:pro"), await can("user:eve", "plan:pro")]).toEqual([true, false]);
});

test("seats of a team: with fewer seats than people nobody is thrown out, and nobody new gets in", async () => {
  const plan = (seat: number) =>
    give(db, "stripe:sub_1", "team:4", { access: ["plan:team"], credits: { seat }, ends: days(33) });
  await plan(5);
  const seats = Array.from({ length: 5 }, id);
  for (const seat of seats) await spend(db, { id: seat, owner: "team:4", kind: "seat" }, null);
  expect(await has(db, me("ada", "team:4"), "plan:team")).toBe(true);
  await plan(3);
  await give(db, "staff:anna/extra", "team:4", { credits: { seat: 1 } });
  expect(await left(db, "team:4", "seat")).toBe(-1);
  await expect(spend(db, { id: id(), owner: "team:4", kind: "seat" }, null)).rejects.toThrow("credits");
  for (const seat of seats.slice(0, 2)) await giveBack(db, seat);
  await spend(db, { id: id(), owner: "team:4", kind: "seat" }, null);
  expect(await left(db, "team:4", "seat")).toBe(0);
});

test("an advert for 30 days, a weekend that is open for everyone, and a trial that nobody gets twice", async () => {
  await give(db, "stripe:cs_1", "advert:77", { access: ["listed"], ends: days(30) });
  await give(db, "staff:anna/open", "everyone", { access: ["plan:member"], ends: days(2) });
  await give(db, "trial:ada", ada, { access: ["plan:pro"], ends: days(14) });
  expect([await has(db, me("eve"), "plan:member"), await known(db, "trial:ada"), await known(db, "trial:ben")]).toEqual(
    [true, true, false],
  );
  await go(20);
  expect([
    await can("advert:77", "listed"),
    await has(db, me("eve"), "plan:member"),
    await can(ada, "plan:pro"),
  ]).toEqual([true, false, false]);
  expect(await known(db, "trial:ada")).toBe(true);
});

test("when the work fails in the same step, the credits are still there", async () => {
  await give(db, "stripe:cs_1", ada, { credits: { picture: 5 } });
  const work = db.transaction(async (tx) => {
    await spend(tx, { id: id(), owner: ada, kind: "picture", amount: 5 }, null);
    throw new Error("no");
  });
  await expect(work).rejects.toThrow("no");
  expect([await left(db, ada, "picture"), await db.$count(spent, eq(spent.kind, "picture"))]).toEqual([5, 0]);
});

const found = async (source: string) =>
  (await db.select({ source: access.source }).from(access).where(under(access.source, source)))
    .map((row) => row.source)
    .toSorted();

test("under a source is itself and what comes after a slash, and no name that only begins the same", async () => {
  const names = ["shop:7", "shop:7/a", "shop:7/a/b", "shop:70", "shop:7%", "shop:8/shop:7", "shop:"];
  for (const source of names) await give(db, source, "user:under", { access: ["course"] });
  expect(await found("shop:7")).toEqual(["shop:7", "shop:7/a", "shop:7/a/b"]);
  expect(await found("shop:7/a")).toEqual(["shop:7/a", "shop:7/a/b"]);
  expect(await found("shop:7%")).toEqual(["shop:7%"]);
});
