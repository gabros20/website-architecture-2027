// Whose is it? A stranger tries every function of the blocks that takes a person, with the ids of somebody else. Nothing
// of hers may be in an answer, and nothing in the database may change. Then the right person does the same, and has to
// get more: a test with a wrong id would pass for ever. scripts/all-blocks.ts puts this file into the project in which
// the gate tries every block; `bun run add` doesn't bring it.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { eq, type SQL, sql } from "drizzle-orm";
import { stripeStandIn } from "../scripts/stripe.ts";
import { session, user } from "./features/account/tables.server.ts";
import { bookings, closings } from "./features/booking/tables.server.ts";
import * as rights from "./features/access/rights.server.ts";
import { give } from "./features/access/store.server.ts";
import * as booking from "./features/booking/store.server.ts";
import * as forms from "./features/forms/store.server.ts";
import { messages } from "./features/forms/tables.server.ts";
import { jobs } from "./features/jobs/tables.server.ts";
import * as keys from "./features/keys/store.server.ts";
import * as mend from "./features/mend/store.server.ts";
import * as notices from "./features/notices/store.server.ts";
import { notices as noticeRows } from "./features/notices/tables.server.ts";
import * as selling from "./features/selling/store.server.ts";
import { purchases } from "./features/selling/tables.server.ts";
import * as staffStore from "./features/staff/store.server.ts";
import { staff, suspensions } from "./features/staff/tables.server.ts";
import * as members from "./features/teams/members.server.ts";
import * as teamPages from "./features/teams/page.server.ts";
import * as projects from "./features/teams/projects.server.ts";
import * as teams from "./features/teams/store.server.ts";
import { invitations, teamMembers } from "./features/teams/tables.server.ts";
import type { Db, Tx } from "./server/db.server.ts";
import { openPglite } from "./server/pglite.server.ts";
import about from "../template.json";

let db: Db;
const bank = stripeStandIn({ site: "http://localhost:1", secret: "whsec_test" });
Object.assign(process.env, { STRIPE_KEY: "rk_test", STRIPE_URL: bank.url });
afterAll(() => bank.stop());

/** The ids of what is Adaline Quill's, or what only staff may see. */
const its = {
  team: "",
  project: "",
  invitation: "",
  key: "",
  notice: "",
  message: "",
  booking: "",
  number: "",
  job: "",
};

const person = (id: string, name: string) => ({
  id,
  name,
  email: `${id}@example.com`,
  emailVerified: true,
  twoFactorEnabled: true,
});
const old = (hours: number) => ({
  createdAt: new Date(Date.now() - hours * 3_600_000),
  what: { kind: "invited", team: "Ink" } as const,
});

beforeAll(async () => {
  db = await openPglite("memory");
  await db
    .insert(user)
    .values([
      person("ada", "Adaline Quill"),
      person("ben", "Ben"),
      person("eve", "Eve"),
      person("sam", "Sam"),
      person("zoe", "Zoe"),
    ]);
  await db.insert(staff).values({ id: "sam" });
  await db.insert(suspensions).values({ id: "zoe", reason: "spam" });
  its.team = (await teams.createTeam(db, "ada", "Quill & Co")).id;
  await db.insert(teamMembers).values({ teamId: its.team, userId: "zoe", role: "member" });
  its.project = (await projects.createProject(db, "ada", its.team, "Quill poster"))!.id;
  its.invitation = (await teams.invite(db, "ada", its.team, "ben@example.com"))!;
  await give(db, "gift:quill", "user:ada", { access: ["course:Quill"] });
  await keys.createKey(db, "ada", { name: "Quill script", may: "write" });
  its.key = (await keys.keysOf(db, "ada"))[0]!.id;
  // An old one of each, and then a newer one of hers.
  await db.insert(noticeRows).values([
    { userId: "ada", ...old(2) },
    { userId: "eve", ...old(1) },
  ]);
  await notices.notify(db, ["ada"], { kind: "invited", team: "Quill & Co" });
  its.notice = (await notices.noticesOf(db, "ada"))[0]!.id;
  const expiresAt = new Date(Date.now() + 86_400_000);
  await db
    .insert(session)
    .values(["ada", "ben", "eve"].map((userId) => ({ id: userId, token: userId, userId, expiresAt })));
  await forms.receive(db, { form: "contact", fields: { message: "It's Quill" }, locale: "en", trap: "x" });
  its.message = (await db.select().from(messages))[0]!.id;
  const starts = new Date(Date.now() + 86_400_000);
  const [offer] = Object.keys((await import("./features/booking/offers.ts")).offers);
  const guest = { name: "Quill", email: "ada@example.com", note: "", locale: "en" as const, sent: "" };
  const time = { starts, ends: new Date(starts.getTime() + 3_600_000), until: starts };
  // One that failed and that nobody tries any more.
  const failed = { error: "The service is away", tries: 1, runAt: null, until: new Date() };
  const stuck = { kind: "tell", data: { text: "It's Quill" }, ...failed };
  its.job = (await db.insert(jobs).values(stuck).returning())[0]!.id;
  its.booking = (
    await db
      .insert(bookings)
      .values({ offer: offer!, state: "asked", ...time, ...guest })
      .returning()
  )[0]!.id;
  await db.insert(closings).values({ key: "The room of Quill", starts: time.starts, ends: time.ends });
  await selling.buy(db, null, await somethingToBuy());
  its.number = (await db.select().from(purchases))[0]!.number;
  await db
    .update(purchases)
    .set({ owner: "user:ada", customer: "cus_quill", state: "paid", paidAt: new Date() })
    .where(eq(purchases.number, its.number));
});

/** The first thing on the shelf, whatever you sell. */
async function somethingToBuy() {
  const { products } = await import("./features/selling/products.ts");
  const [product, { prices }] = Object.entries(products)[0]! as [string, { prices: readonly string[] }];
  return { product, price: prices[0]!, locale: "en" } as unknown as Parameters<typeof selling.buy>[2];
}

type Try = [whoever: string, attempt: (tx: Tx, who: string) => unknown];
const tries: Record<string, Try> = {
  "booking/plan": ["sam", (tx, who) => booking.plan(tx, who)],
  "booking/decide": ["sam", (tx, who) => booking.decide(tx, who, { act: "cancel", id: its.booking, version: 0 })],
  "forms/inbox": ["sam", (tx, who) => forms.inbox(tx, who)],
  "forms/release": ["sam", (tx, who) => forms.release(tx, who, its.message)],
  "forms/remove": ["sam", (tx, who) => forms.remove(tx, who, its.message)],
  "access/myAccess": ["ada", (tx, who) => rights.myAccess(tx, who)],
  "keys/keysOf": ["ada", (tx, who) => keys.keysOf(tx, who)],
  "keys/deleteKey": ["ada", (tx, who) => keys.deleteKey(tx, who, its.key)],
  "mend/jobsInTrouble": ["sam", (tx, who) => mend.jobsInTrouble(tx, who)],
  "mend/tryAgain": ["sam", (tx, who) => mend.tryAgain(tx, who, { id: its.job, tries: 1 })],
  "mend/letGo": ["sam", (tx, who) => mend.letGo(tx, who, { id: its.job, tries: 1 })],
  "notices/unread": ["ada", (tx, who) => notices.unread(tx, who)],
  "notices/noticesOf": ["ada", (tx, who) => notices.noticesOf(tx, who)],
  "notices/markRead": ["ada", (tx, who) => notices.markRead(tx, who, its.notice)],
  "selling/purchasesOf": ["ada", (tx, who) => selling.purchasesOf(tx, who)],
  "selling/manage": ["ada", (tx, who) => selling.manage(tx, who, its.number, "en")],
  "staff/people": ["sam", (tx, who) => staffStore.people(tx, who, "quill")],
  "staff/personPage": ["sam", (tx, who) => staffStore.personPage(tx, who, "ada")],
  "staff/suspend": ["sam", (tx, who) => staffStore.suspend(tx, who, "ada", "other")],
  "staff/restore": ["sam", (tx, who) => staffStore.restore(tx, who, "zoe")],
  "teams/teamsOf": ["ada", (tx, who) => teams.teamsOf(tx, who)],
  "teams/inTeam": [
    "ada",
    (tx, who) =>
      tx
        .select({ id: invitations.id })
        .from(invitations)
        .where(teams.inTeam(tx, who, its.team)),
  ],
  "teams/roleIn": ["ada", (tx, who) => teams.roleIn(tx, who, its.team)],
  "teams/heldRole": ["ada", (tx, who) => teams.heldRole(tx, who, its.team)],
  "teams/invite": ["ada", (tx, who) => teams.invite(tx, who, its.team, "eve@example.com")],
  "teams/join": ["ben", (tx, who) => teams.join(tx, who, its.invitation)],
  "teams/teamPage": ["ada", (tx, who) => teamPages.teamPage(tx, who, its.team)],
  "teams/invitationPage": ["ben", (tx, who) => teamPages.invitationPage(tx, who, its.invitation)],
  "teams/sendInvitation": [
    "ada",
    (tx, who) => teamPages.sendInvitation(tx, who, { team: its.team, email: "eve@example.com", locale: "en" }),
  ],
  "teams/onlyOwnedBy": ["ada", (tx, who) => teams.onlyOwnedBy(tx, who)],
  "teams/membersOf": ["ada", (tx, who) => members.membersOf(tx, who, its.team)],
  "teams/setRole": ["ada", (tx, who) => members.setRole(tx, who, { teamId: its.team, userId: "zoe" }, "owner")],
  "teams/takeOut": ["ada", (tx, who) => members.takeOut(tx, who, { teamId: its.team, userId: "zoe" })],
  "teams/invitationsOf": ["ada", (tx, who) => members.invitationsOf(tx, who, its.team)],
  "teams/cancelInvitation": ["ada", (tx, who) => members.cancelInvitation(tx, who, its.team, "ben@example.com")],
  "teams/renameTeam": ["ada", (tx, who) => members.renameTeam(tx, who, its.team, "Mine")],
  "teams/deleteTeam": ["ada", (tx, who) => members.deleteTeam(tx, who, its.team)],
  "teams/createProject": ["ada", (tx, who) => projects.createProject(tx, who, its.team, "Mine")],
  "teams/renameProject": [
    "ada",
    (tx, who) => projects.renameProject(tx, who, { teamId: its.team, id: its.project, version: 0 }, "Mine"),
  ],
  "teams/projectsOf": ["ada", (tx, who) => projects.projectsOf(tx, who, its.team)],
  "teams/exportProjects": ["ada", (tx, who) => Array.fromAsync(projects.exportProjects(tx, who, its.team))],
};
/** These take nobody else's id: what they do is about the person themselves, whoever asks. */
const OWN = [
  "agents/endTalks",
  "agents/forgetTalks",
  "keys/createKey",
  "keys/dropKeys",
  "profile/rename",
  "second-step/hasSecondStep",
  "staff/isSuspended",
  "teams/createTeam",
  "teams/leaveTeams",
  "uploads/removeUploads",
  // What opens it is the code, and whoever has that may.
  "selling/openCode",
  // It makes others wait and tells nothing.
  "teams/lock",
];
/** The same, and only the AI templates have them. */
const OWN_AI = ["usage/payFrom"];

test("every function that takes a person is in this file", async () => {
  const files = Object.values(about.blocks).flatMap((block) => Object.keys(block.files));
  const found: string[] = [];
  for (const path of files.filter((one) => one.startsWith("src/features/") && one.endsWith(".server.ts")))
    for (const [, name] of (await Bun.file(path).text()).matchAll(
      /export (?:async )?(?:const|function) (\w+)(?: = )?(?:async )?\(\s*(?:db|tx): [\w |]+,\s*\w+Id: string/g,
    ))
      found.push(`${path.split("/")[2]}/${name}`);
  expect(found.length).toBeGreaterThan(25);
  const ai = OWN_AI.filter((name) => found.includes(name));
  expect(found.toSorted()).toEqual([...Object.keys(tries), ...OWN, ...ai].toSorted());
});

async function rowsOf<Row extends Record<string, unknown>>(tx: Tx, query: SQL) {
  return ((await tx.execute<Row>(query)) as { rows: Row[] }).rows;
}
/** Every row there is, as text. */
async function everything(tx: Tx) {
  const names = await rowsOf<{ name: string }>(
    tx,
    sql`select table_name as name from information_schema.tables where table_schema = 'public' order by 1`,
  );
  const all: string[] = [];
  for (const { name } of names) {
    const row = sql`to_jsonb(t)::text`;
    const [table] = await rowsOf<{ text: string | null }>(
      tx,
      sql`select string_agg(${row}, ',' order by ${row}) as text from ${sql.identifier(name)} t`,
    );
    all.push(`${name}: ${table!.text ?? ""}`);
  }
  return all;
}
/** What somebody got and what it changed. Afterwards it is as if nobody had asked. */
async function attempt([, work]: Try, who: string) {
  let got = { answer: "", changed: [] as string[] };
  const undo = new Error("undo");
  await db
    .transaction(async (tx) => {
      const before = await everything(tx);
      const answer = await tx.transaction(async (inner) => JSON.stringify(await work(inner, who)) ?? "").catch(String);
      const after = await everything(tx);
      got = { answer, changed: after.filter((table, i) => table !== before[i]) };
      throw undo;
    })
    .catch((error: unknown) => {
      if (error !== undo) throw error;
    });
  return got;
}

for (const [name, one] of Object.entries(tries))
  test(`${name}: a stranger gets nothing and changes nothing`, async () => {
    const stranger = await attempt(one, "eve");
    expect(stranger.answer).not.toMatch(/quill/i);
    expect(stranger.changed).toEqual([]);
    expect(await attempt(one, one[0])).not.toEqual(stranger);
  });

// A change of one's own must not reach the rows of others either.
test("whoever reads their notices leaves those of others unread", async () => {
  const [mine] = await notices.noticesOf(db, "eve");
  await notices.markRead(db, "eve", mine!.id);
  expect([await notices.unread(db, "eve"), await notices.unread(db, "ada")]).toEqual([0, 2]);
});

test("a stranger who knows the id of a team doesn't get it by making one with the same id", async () => {
  const again: Try = ["ada", (tx, who) => teams.createTeam(tx, who, "Mine", its.team)];
  const stranger = await attempt(again, "eve");
  expect(stranger.answer).not.toMatch(/quill/i);
  expect(stranger.changed).toEqual([]);
  expect((await attempt(again, "ada")).answer).toContain("Quill & Co");
});

test("the keys of others take no room, and stay when somebody drops their own", async () => {
  for (let i = (await keys.keysOf(db, "ben")).length; i < keys.KEYS; i++)
    await keys.createKey(db, "ben", { name: `${i}`, may: "read" });
  await keys.createKey(db, "eve", { name: "Hers", may: "read" });
  await keys.dropKeys(db, "eve");
  const left = await Promise.all(["ada", "ben", "eve"].map(async (who) => (await keys.keysOf(db, who)).length));
  expect(left).toEqual([1, keys.KEYS, 0]);
});

test("a suspension ends the sessions of that person and of nobody else", async () => {
  expect(await staffStore.suspend(db, "sam", "ben", "spam")).toBe(true);
  expect((await db.select({ id: session.userId }).from(session)).map(({ id }) => id).toSorted()).toEqual([
    "ada",
    "eve",
  ]);
});
