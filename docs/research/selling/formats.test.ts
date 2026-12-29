// Every format of docs/selling.md, said with the atoms. Run it with an empty Postgres:
// MODEL_URL=postgres://… bun test docs/research/selling
import { afterAll, beforeEach, expect, test } from "bun:test";
import { end, give, giveBack, left, may, pass, setUp, since, spend, sql } from "./model.ts";

const day = (n: number, hours = 0) => new Date(Date.UTC(2027, 0, 1 + n, hours));
const id = () => crypto.randomUUID();
const [ada, ben, eve] = ["user:ada", "user:ben", "user:eve"];
beforeEach(async () => void (await setUp()));
afterAll(async () => void (await sql.end()));

test("course, e-book, template, lifetime deal: once, for good, and gone when the money goes back", async () => {
  await give("stripe:cs_1", ada, { access: ["course:astro"] }, day(0));
  await give("stripe:cs_1", ada, { access: ["course:astro"] }, day(1));
  expect(await may([ada], "course:astro", day(900))).toBe(true);
  expect(await may([ben], "course:astro", day(1))).toBe(false);
  await end("stripe:cs_1", "refunded", day(5), true);
  expect([await may([ada], "course:astro", day(6)), await may([ada], "course:astro", day(1))]).toEqual([false, false]);
});

test("bundle: one purchase, several rights, and what somebody had already stays after the bundle goes back", async () => {
  await give("stripe:cs_1", ada, { access: ["course:astro"] }, day(0));
  await give("stripe:cs_2", ada, { access: ["course:astro", "course:css", "book:type"] }, day(1));
  await end("stripe:cs_2", "refunded", day(2), true);
  expect(await may([ada], "course:astro", day(3))).toBe(true);
  expect(await may([ada], "course:css", day(3))).toBe(false);
});

test("membership: each payment moves the end, and a missed event ends it late, never not at all", async () => {
  for (let month = 0; month < 3; month++) await give("stripe:sub_1", ada, { access: ["plan:member"], ends: day(33 + 30 * month) }, day(30 * month));
  expect(await may([ada], "plan:member", day(92))).toBe(true);
  expect(await may([ada], "plan:member", day(94))).toBe(false);
});

test("magazine: the issues that came out while somebody paid stay theirs, the ones in a break don't become theirs", async () => {
  await give("stripe:sub_1", ada, { access: ["plan:reader"], ends: day(30) }, day(0));
  await give("stripe:sub_1", ada, { access: ["plan:reader"], ends: day(90) }, day(60));
  expect([await may([ada], "plan:reader", day(10)), await may([ada], "plan:reader", day(45)), await may([ada], "plan:reader", day(70))]).toEqual([true, false, true]);
});

test("software with a year of updates: the versions of that year keep working", async () => {
  await give("stripe:cs_1", ada, { access: ["app:updates"], ends: day(365) }, day(0));
  expect([await may([ada], "app:updates", day(300)), await may([ada], "app:updates", day(400))]).toEqual([true, false]);
});

test("instalments: three payments, then for good", async () => {
  await give("stripe:sub_1", ada, { access: ["course:astro"], ends: day(33) }, day(0));
  await give("stripe:sub_1", ada, { access: ["course:astro"], ends: day(63) }, day(30));
  await give("stripe:sub_1", ada, { access: ["course:astro"], ends: null }, day(60));
  expect(await may([ada], "course:astro", day(2000))).toBe(true);
});

test("preorder and a course with a start day: paid now, open later", async () => {
  await give("stripe:cs_1", ada, { access: ["course:astro"], starts: day(40) }, day(0));
  await give("stripe:cs_1", ada, { access: ["course:astro"], starts: day(40) }, day(1));
  expect([await may([ada], "course:astro", day(39)), await may([ada], "course:astro", day(41))]).toEqual([false, true]);
});

test("lessons that open one after the other: each person has their own calendar", async () => {
  await give("stripe:cs_1", ada, { access: ["course:astro"] }, day(0));
  await give("stripe:cs_2", ben, { access: ["course:astro"] }, day(10));
  const open = async (who: string, at: Date) => Math.floor((at.getTime() - (await since([who], "course:astro", at))!.getTime()) / 86_400_000 / 7) + 1;
  expect([await open(ada, day(15)), await open(ben, day(15))]).toEqual([3, 1]);
});

test("trial: once for each person, and buying during it loses nothing", async () => {
  await give(`trial:${ada}`, ada, { access: ["plan:pro"], ends: day(14) }, day(0));
  await give("stripe:sub_1", ada, { access: ["plan:pro"], ends: day(40) }, day(7));
  expect(await may([ada], "plan:pro", day(20))).toBe(true);
  const again = await sql`select 1 from access where source = ${`trial:${ada}`}`;
  expect(again).toHaveLength(1);
});

test("film to rent: start within 30 days, then 48 hours", async () => {
  await give("stripe:cs_1", ada, { credits: { "rent:film": 1 }, ends: day(30) }, day(0));
  const play = (at: Date) => spend(id(), ada, "rent:film", 1, at, (tx, source) => tx`insert into access values (${source}, ${ada}, 'film:7', ${at}, ${new Date(at.getTime() + 48 * 3_600_000)})`);
  expect(await play(day(20))).toBe(true);
  expect(await play(day(21))).toBe(false);
  expect([await may([ada], "film:7", day(21, 23)), await may([ada], "film:7", day(22, 1))]).toEqual([true, false]);
  await end("stripe:cs_1", "refunded", day(21), true);
  expect(await may([ada], "film:7", day(21, 1))).toBe(false);
});

test("credits for pictures: bought ones stay, the monthly ones end and go first, a failed picture costs nothing", async () => {
  await give("stripe:cs_1", ada, { credits: { picture: 100 } }, day(0));
  await give("stripe:sub_1/january", ada, { credits: { picture: 20 }, ends: day(30) }, day(0));
  const one = id();
  await spend(one, ada, "picture", 25, day(1));
  await spend(one, ada, "picture", 25, day(1)); // A second click on the same order.
  expect(await left(ada, "picture", day(1))).toBe(95);
  await giveBack(one);
  expect([await left(ada, "picture", day(1)), await left(ada, "picture", day(31))]).toEqual([120, 100]);
  await spend(id(), ada, "picture", 15, day(2));
  expect(await left(ada, "picture", day(31))).toBe(100);
  expect(await spend(id(), ada, "picture", 101, day(31))).toBe(false);
});

test("AI answer or phone minutes: hold the most it can cost, give back what it didn't need", async () => {
  await give("stripe:cs_1", ada, { credits: { minute: 10 } }, day(0));
  const call = id();
  expect(await spend(call, ada, "minute", 8, day(1))).toBe(true);
  expect(await spend(id(), ada, "minute", 3, day(1))).toBe(false);
  await giveBack(call, 5);
  expect(await left(ada, "minute", day(1))).toBe(7);
});

test("five coaching hours: booking one takes one, cancelling in time gives it back", async () => {
  await give("stripe:cs_1", ada, { credits: { coaching: 5 }, ends: day(180) }, day(0));
  const booking = id();
  await spend(booking, ada, "coaching", 1, day(1));
  await giveBack(booking);
  await giveBack(booking);
  expect(await left(ada, "coaching", day(2))).toBe(5);
});

test("credits that go back after half of them are used: what is used is used, the rest is gone", async () => {
  await give("stripe:cs_1", ada, { credits: { picture: 100 } }, day(0));
  await spend(id(), ada, "picture", 60, day(1));
  await end("stripe:cs_1", "refunded", day(2), true);
  expect(await left(ada, "picture", day(3))).toBe(0);
});

test("bought as a guest, or as a gift: a secret name owns it until somebody opens the link, and a refund still finds it", async () => {
  await give("stripe:cs_1", "code:7Hq2", { access: ["course:astro"] }, day(0));
  const claims = await Promise.all([ada, ben, eve].map((who) => pass("code:7Hq2", who)));
  expect(claims.filter(Boolean)).toHaveLength(1);
  const winner = [ada, ben, eve][claims.indexOf(true)]!;
  expect(await may([winner], "course:astro", day(1))).toBe(true);
  await end("stripe:cs_1", "refunded", day(2), true);
  expect(await may([winner], "course:astro", day(3))).toBe(false);
});

test("a year as a gift: the year begins when it is opened, not when it is bought", async () => {
  await give("stripe:cs_1", "code:7Hq2", { credits: { "year:member": 1 }, ends: day(365) }, day(0));
  await pass("code:7Hq2", ben);
  await spend(id(), ben, "year:member", 1, day(100), (tx, source) => tx`insert into access values (${source}, ${ben}, 'plan:member', ${day(100)}, ${day(465)})`);
  expect([await may([ben], "plan:member", day(460)), await may([ben], "plan:member", day(470))]).toEqual([true, false]);
});

test("a company buys 20 places and gives out links", async () => {
  await Promise.all(Array.from({ length: 20 }, (_, n) => give(`stripe:cs_1/${n}`, `code:c${n}`, { access: ["course:astro"] }, day(0))));
  expect(await pass("code:c3", ada)).toBe(true);
  expect(await pass("code:c3", ben)).toBe(false);
});

test("a code from a campaign: a free month for the first 100, once for each person", async () => {
  await give("campaign:launch", "code:LAUNCH", { credits: { "month:pro": 100 }, ends: day(30) }, day(0));
  const redeem = async (who: string) => {
    const once = new Bun.CryptoHasher("md5").update(`LAUNCH/${who}`).digest("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
    return spend(once, "code:LAUNCH", "month:pro", 1, day(1), (tx) => tx`insert into access values (${`code:LAUNCH/${who}`}, ${who}, 'plan:pro', ${day(1)}, ${day(31)})`);
  };
  const people = Array.from({ length: 150 }, (_, n) => `user:${n}`);
  const got = await Promise.all([...people, ...people.slice(0, 20)].map(redeem));
  expect((await sql`select count(*)::int n from access`)[0].n).toBe(100);
  expect(await left("code:LAUNCH", "month:pro", day(1))).toBe(0);
  expect(got.filter(Boolean).length).toBeGreaterThanOrEqual(100);
});

test("a team with seats: the team owns the plan, a seat is a credit, fewer seats than members lets nobody new in", async () => {
  await give("stripe:sub_1", "team:4", { access: ["plan:team"], credits: { seat: 5 }, ends: day(33) }, day(0));
  const joined = await Promise.all(Array.from({ length: 9 }, () => { const seat = id(); return spend(seat, "team:4", "seat", 1, day(1)).then((ok) => ok && seat); }));
  expect(joined.filter(Boolean)).toHaveLength(5);
  expect(await may([ada, "team:4"], "plan:team", day(2))).toBe(true);
  await give("stripe:sub_1", "team:4", { access: ["plan:team"], credits: { seat: 3 }, ends: day(33) }, day(3));
  expect(await left("team:4", "seat", day(4))).toBe(-2);
  await give("staff:anna/extra", "team:4", { credits: { seat: 1 } }, day(4));
  expect(await spend(id(), "team:4", "seat", 1, day(4))).toBe(false);
  await end("staff:anna/extra", "a mistake", day(4));
  for (const seat of joined.filter(Boolean).slice(0, 2)) await giveBack(seat as string);
  expect(await spend(id(), "team:4", "seat", 1, day(5))).toBe(false);
});

test("a job advert for 30 days, a highlighted entry: the owner is a thing and no person", async () => {
  await give("stripe:cs_1", "advert:77", { access: ["listed"], ends: day(30) }, day(0));
  const shown = await sql`select owner from access where what = 'listed' and starts <= ${day(3)} and (ends is null or ends > ${day(3)})`;
  expect(shown.map((row: any) => row.owner)).toEqual(["advert:77"]);
});

test("open for all this weekend, an article anybody may read", async () => {
  await give("staff:anna/open-day", "everyone", { access: ["plan:member"], ends: day(2) }, day(0));
  expect([await may([ada, "everyone"], "plan:member", day(1)), await may(["everyone"], "plan:member", day(3))]).toEqual([true, false]);
});

test("a room on Discord, a repository, a mailing list: what is true here and not there yet, also when time ended it", async () => {
  await sql.unsafe("drop table if exists there; create table there (owner text primary key)");
  await sql`insert into there values (${ada}), (${eve})`;
  await give("stripe:sub_1", ada, { access: ["plan:member"], ends: day(30) }, day(0));
  await give("stripe:sub_2", ben, { access: ["plan:member"], ends: day(60) }, day(0));
  const differ = (at: Date) => sql`with here as (select distinct owner from access where what = 'plan:member' and starts <= ${at} and (ends is null or ends > ${at}))
    select coalesce(here.owner, there.owner) owner, there.owner is null "in" from here full join there using (owner) where here.owner is null or there.owner is null order by 1`;
  expect([...(await differ(day(1)))]).toEqual([{ owner: ben, in: true }, { owner: eve, in: false }]);
  expect((await differ(day(31))).map((row: any) => row.owner)).toEqual([ada, ben, eve]);
});

test("the card fails, access ends, the same subscription is paid again a week later", async () => {
  await give("stripe:sub_1", ada, { access: ["plan:pro"], ends: day(33) }, day(0));
  await end("stripe:sub_1", "not paid", day(40));
  await give("stripe:sub_1", ada, { access: ["plan:pro"], ends: day(70) }, day(47));
  expect([await may([ada], "plan:pro", day(43)), await may([ada], "plan:pro", day(50))]).toEqual([false, true]);
});

test("somebody goes from the large plan to the small one: what the source no longer gives is over", async () => {
  await give("stripe:sub_1", ada, { access: ["plan:pro", "plan:member"], credits: { picture: 50 }, ends: day(33) }, day(0));
  await give("stripe:sub_1", ada, { access: ["plan:member"], ends: day(63) }, day(30));
  expect([await may([ada], "plan:pro", day(31)), await may([ada], "plan:member", day(31))]).toEqual([false, true]);
  expect(await left(ada, "picture", day(31))).toBe(0);
});

test("a subscription as a gift goes on after a break for the one who opened it, not for the empty code", async () => {
  await give("stripe:sub_1", "code:7Hq2", { access: ["plan:member"], ends: day(30) }, day(0));
  await pass("code:7Hq2", ben);
  await give("stripe:sub_1", "code:7Hq2", { access: ["plan:member"], ends: day(90) }, day(60));
  expect(await may([ben], "plan:member", day(61))).toBe(true);
});

test("ten events of one purchase at the same moment, some while the gift is opened", async () => {
  const again = () => give("stripe:cs_1", "code:7Hq2", { access: ["course:astro"], credits: { picture: 10 } }, day(0));
  await again();
  await Promise.all([again(), again(), pass("code:7Hq2", ben), ...Array.from({ length: 8 }, again)]);
  expect((await sql`select count(*)::int n from access`)[0].n).toBe(1);
  expect([await may([ben], "course:astro", day(1)), await left(ben, "picture", day(1))]).toEqual([true, 10]);
});

test("money back before a preorder opens, and the same event once more", async () => {
  await give("stripe:cs_1", ada, { access: ["course:astro"], starts: day(40) }, day(0));
  await end("stripe:cs_1", "refunded", day(3), true);
  await end("stripe:cs_1", "refunded", day(4), true);
  expect(await may([ada], "course:astro", day(41))).toBe(false);
});

test("the first news of a purchase comes ten times at once, a moment apart", async () => {
  await Promise.all(Array.from({ length: 10 }, (_, n) => give("stripe:cs_1", ada, { access: ["course:astro"], credits: { picture: 10 } }, new Date(day(0).getTime() + n))));
  expect((await sql`select count(*)::int n from access`)[0].n).toBe(1);
  expect(await left(ada, "picture", day(1))).toBe(10);
});
