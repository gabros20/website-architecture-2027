import { beforeAll, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { leave } from "../account/acting.server.ts";
import { user } from "../account/tables.server.ts";
import { invitations, teamMembers, teams } from "./tables.server.ts";
import { createProject, renameProject } from "./projects.server.ts";
import { createTeam, invite, join, onlyOwnedBy, roleIn, teamsOf } from "./store.server.ts";

const ada = { id: "ada", name: "Ada", email: "ada@example.com" };
const ben = { id: "ben", name: "Ben", email: "ben@example.com", emailVerified: true };
const eve = { id: "eve", name: "Eve", email: "eve@example.com", emailVerified: true };
let db: Db;
let team: string;

beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values([ada, ben, eve]);
  team = (await createTeam(db, ada.id, "Print")).id;
});

test("somebody outside a team neither adds nor changes anything", async () => {
  const project = (await createProject(db, ada.id, team, "Poster"))!;
  expect(await createProject(db, eve.id, team, "Mine now")).toBeNull();
  expect(await renameProject(db, eve.id, { teamId: team, id: project.id, version: 0 }, "Mine now")).toBe(false);
  // Naming a team of her own does not help either.
  const hers = await createTeam(db, eve.id, "Eve");
  expect(await renameProject(db, eve.id, { teamId: hers.id, id: project.id, version: 0 }, "Mine now")).toBe(false);
  expect(await renameProject(db, ada.id, { teamId: team, id: project.id, version: 0 }, "Big poster")).toBe(true);
});

test("an invitation works once, for its own address", async () => {
  expect(await invite(db, eve.id, team, "friend@example.com")).toBeNull();
  const link = (await invite(db, ada.id, team, "Ben@Example.com"))!;
  expect(await join(db, eve.id, link)).toBeNull();
  expect(await join(db, ben.id, link)).toBe(team);
  expect(await join(db, ben.id, link)).toBeNull();
  expect(await roleIn(db, ben.id, team)).toBe("member");
  expect((await teamsOf(db, ben.id)).map((one) => one.name)).toEqual(["Print"]);
});

test("the newest invitation counts, and old ones are gone", async () => {
  const [first, second] = [
    await invite(db, ada.id, team, "eve@example.com"),
    await invite(db, ada.id, team, eve.email),
  ];
  expect(await db.$count(invitations)).toBe(1);
  expect(await join(db, eve.id, first!)).toBeNull();
  await db.update(invitations).set({ expiresAt: new Date(0) });
  expect(await join(db, eve.id, second!)).toBeNull();
  await invite(db, ada.id, team, "friend@example.com");
  expect((await db.select().from(invitations)).map(({ email }) => email)).toEqual(["friend@example.com"]);
});

test("whoever only says that an address is theirs doesn't get in", async () => {
  const link = (await invite(db, ada.id, team, eve.email))!;
  await db.update(user).set({ emailVerified: false }).where(eq(user.id, eve.id));
  expect(await join(db, eve.id, link)).toBeNull();
  // It wasn't used up.
  await db.update(user).set({ emailVerified: true }).where(eq(user.id, eve.id));
  expect(await join(db, eve.id, link)).toBe(team);
  await db.delete(teamMembers).where(eq(teamMembers.userId, eve.id));
});

test("the last owner can't leave the others behind, and a team without others goes too", async () => {
  expect((await onlyOwnedBy(db, ada.id)).map((one) => one.id)).toEqual([team]);
  expect(await onlyOwnedBy(db, ben.id)).toEqual([]);
  // The same way as when the account is deleted.
  const own = await createTeam(db, ada.id, "Only hers");
  const said = await leave(db, ada.id).catch((error: unknown) => (error as Error).message);
  expect(said).toBe("lastOwner");
  expect(await roleIn(db, ada.id, own.id)).toBe("owner");

  await db.update(teamMembers).set({ role: "owner" }).where(eq(teamMembers.userId, ben.id));
  await leave(db, ada.id);
  expect((await teamsOf(db, ben.id)).map((one) => one.name)).toEqual(["Print"]);
  expect(await db.$count(teams, eq(teams.id, own.id))).toBe(0);
  expect(await leave(db, ben.id)).toBeUndefined();
  expect(await db.$count(teams, eq(teams.id, team))).toBe(0);
});
