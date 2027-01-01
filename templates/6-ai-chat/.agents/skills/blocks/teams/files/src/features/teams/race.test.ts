// Two owners leave at the same moment, and somebody is taken out while they still do something. The Postgres inside the tests has one connection, so this needs a real, empty one:
// RACE_URL=postgres://… bun test teams/race. Run it after a change in this folder.
import { expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "../../server/schema.ts";
import { user } from "../account/tables.server.ts";
import { leaveTeams } from "./leaving.server.ts";
import { membersOf, setRole } from "./members.server.ts";
import { createProject, renameProject } from "./projects.server.ts";
import { createTeam, invite, join } from "./store.server.ts";
import { invitations, teamMembers, teamProjects, teams } from "./tables.server.ts";

const url = process.env.RACE_URL;

test.skipIf(!url)("of two owners who leave together one stays, and the team keeps an owner", async () => {
  const client = postgres(url!, { max: 20, onnotice: () => {} });
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  for (let round = 0; round < 20; round++) {
    const [a, b, c] = ["a", "b", "c"].map((name) => `${name}-${crypto.randomUUID()}`) as [string, string, string];
    await db.insert(user).values([a, b, c].map((id) => ({ id, name: id, email: `${id}@example.com` })));
    const team = await createTeam(db, a, "Print");
    await db.insert(teamMembers).values([
      { teamId: team.id, userId: b, role: "owner" },
      { teamId: team.id, userId: c, role: "member" },
    ]);
    const said = await Promise.allSettled([leaveTeams(db, a), leaveTeams(db, b)]);
    expect(said.map(({ status }) => status).toSorted()).toEqual(["fulfilled", "rejected"]);
  }
  expect(await db.$count(teams)).toBe(20);

  // Somebody is being taken out, and that isn't saved yet. What they do now waits, and then it's too late.
  const [last] = await db.select().from(teamMembers).where(eq(teamMembers.role, "owner")).limit(1);
  const { teamId, userId } = last!;
  const saved = Promise.withResolvers<void>();
  const isOut = Promise.withResolvers<void>();
  const out = db.transaction(async (tx) => {
    await tx.delete(teamMembers).where(eq(teamMembers.userId, userId));
    isOut.resolve();
    await saved.promise;
  });
  await isOut.promise;
  const late = Promise.all([createProject(db, userId, teamId, "Mine"), invite(db, userId, teamId, "x@example.com")]);
  await Bun.sleep(200);
  saved.resolve();
  await out;
  expect(await late).toEqual([null, null]);
  expect([await db.$count(teamProjects), await db.$count(invitations)]).toEqual([0, 0]);

  // The only one in a team deletes their account and has just seen that nobody else is in it. Now somebody joins.
  const [ann, bob] = ["ann", "bob"].map((name) => `${name}-${crypto.randomUUID()}`) as [string, string];
  await db
    .insert(user)
    .values([ann, bob].map((id) => ({ id, name: id, email: `${id}@example.com`, emailVerified: true })));
  const small = await createTeam(db, ann, "Small");
  const link = await invite(db, ann, small.id, `${bob}@example.com`);
  const go = Promise.withResolvers<void>();
  const isHeld = Promise.withResolvers<void>();
  const held = db.transaction(async (tx) => {
    await tx.select().from(teamMembers).where(eq(teamMembers.userId, ann)).for("share");
    isHeld.resolve();
    await go.promise;
  });
  await isHeld.promise;
  const leaving = leaveTeams(db, ann); // stops where it deletes
  await Bun.sleep(200);
  const joining = join(db, bob, link!);
  await Bun.sleep(200);
  go.resolve();
  await Promise.all([held, leaving]);
  expect(await joining).toBeNull();
  expect(await db.$count(teams, eq(teams.id, small.id))).toBe(0);

  // Two owners make each other a member. One of them is too late, and there is still an owner.
  for (let round = 0; round < 20; round++) {
    const [a, b] = ["a", "b"].map((name) => `${name}-${crypto.randomUUID()}`) as [string, string];
    await db.insert(user).values([a, b].map((id) => ({ id, name: id, email: `${id}@example.com` })));
    const { id } = await createTeam(db, a, "Two");
    await db.insert(teamMembers).values({ teamId: id, userId: b, role: "owner" });
    const done = await Promise.all([
      setRole(db, a, { teamId: id, userId: b }, "member"),
      setRole(db, b, { teamId: id, userId: a }, "member"),
    ]);
    expect(done.toSorted()).toEqual([false, true]);
    expect((await membersOf(db, a, id)).filter(({ role }) => role === "owner")).toHaveLength(1);
  }

  // Everybody works while somebody leaves. Nobody waits for somebody who waits for them.
  for (let round = 0; round < 20; round++) {
    const [a, b] = ["a", "b"].map((name) => `${name}-${crypto.randomUUID()}`) as [string, string];
    await db.insert(user).values([a, b].map((id) => ({ id, name: id, email: `${id}@example.com` })));
    const { id } = await createTeam(db, a, "Busy");
    await db.insert(teamMembers).values({ teamId: id, userId: b, role: "owner" });
    const work = (who: string) => Array.from({ length: 4 }, (_, n) => createProject(db, who, id, `${n}`));
    const all = [...work(b), leaveTeams(db, b), ...work(b), ...work(a), invite(db, a, id, "y@example.com")];
    const said = await Promise.allSettled(all);
    expect(said.filter(({ status }) => status === "rejected")).toEqual([]);
  }

  // Ten save the same page at the same moment. One gets through, and the others hear that it has changed.
  const owner = `o-${crypto.randomUUID()}`;
  await db.insert(user).values({ id: owner, name: owner, email: `${owner}@example.com` });
  const { id: own } = await createTeam(db, owner, "Same");
  const { id, version } = (await createProject(db, owner, own, "Poster"))!;
  const saves = Array.from({ length: 10 }, (_, n) => renameProject(db, owner, { teamId: own, id, version }, `${n}`));
  const ends = await Promise.allSettled(saves);
  expect(ends.filter((end) => end.status === "fulfilled" && end.value)).toHaveLength(1);
  expect(ends.filter((end) => end.status === "rejected" && String(end.reason).includes("changed"))).toHaveLength(9);
  await client.end();
});
