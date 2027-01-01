import { beforeAll, beforeEach, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import {
  cancelInvitation,
  deleteTeam,
  invitationsOf,
  membersOf,
  renameTeam,
  setRole,
  takeOut,
} from "./members.server.ts";
import { createProject } from "./projects.server.ts";
import { createTeam, invite, join, roleIn, teamsOf } from "./store.server.ts";
import { invitations, teamMembers, teamProjects, teams } from "./tables.server.ts";

let db: Db;
let team: string;
beforeAll(async () => {
  db = await openPglite("memory");
  await db
    .insert(user)
    .values(
      ["ada", "ben", "cleo", "eve"].map((id) => ({ id, name: id, email: `${id}@example.com`, emailVerified: true })),
    );
});
/** Ada owns it, Ben and Cleo are in it, Eve has a team of her own. */
beforeEach(async () => {
  await db.delete(teams);
  team = (await createTeam(db, "ada", "Print")).id;
  await db
    .insert(teamMembers)
    .values(["ben", "cleo"].map((userId) => ({ teamId: team, userId, role: "member" as const })));
  await createTeam(db, "eve", "Hers");
});
const roles = async () => Object.fromEntries((await membersOf(db, "ada", team)).map(({ id, role }) => [id, role]));
const of = (userId: string) => ({ teamId: team, userId });

test("who may do what: an owner everything, a member only leaves, and somebody outside nothing", async () => {
  await invite(db, "ada", team, "new@example.com");
  for (const who of ["ben", "eve"]) {
    expect(await setRole(db, who, of(who), "owner")).toBe(false);
    expect(await setRole(db, who, of("ada"), "member")).toBe(false);
    expect(await takeOut(db, who, of("cleo"))).toBe(false);
    expect(await renameTeam(db, who, team, "Mine")).toBe(false);
    expect(await deleteTeam(db, who, team)).toBe(false);
    expect(await invitationsOf(db, who, team)).toEqual([]);
    expect(await cancelInvitation(db, who, team, "new@example.com")).toBe(false);
  }
  expect((await membersOf(db, "ben", team)).map(({ email }) => email)).toEqual([
    "ada@example.com",
    "ben@example.com",
    "cleo@example.com",
  ]);
  expect(await membersOf(db, "eve", team)).toEqual([]);
  // An owner of another team is nobody here, and can't be made anything here either.
  expect(await setRole(db, "ada", of("eve"), "owner")).toBe(false);
  expect([await roles(), await db.$count(invitations)]).toEqual([{ ada: "owner", ben: "member", cleo: "member" }, 1]);
});

test("leaving and being taken out end it at once, also what the person had open", async () => {
  expect(await takeOut(db, "ben", of("ben"))).toBe(true);
  expect(await takeOut(db, "ada", of("cleo"))).toBe(true);
  expect(await takeOut(db, "ada", of("cleo"))).toBe(false);
  expect(await createProject(db, "ben", team, "Too late")).toBeNull();
  expect(await teamsOf(db, "cleo")).toEqual([]);
  expect(await roles()).toEqual({ ada: "owner" });
});

test("whoever was taken out doesn't come back with an invitation that was still open", async () => {
  const old = await invite(db, "ada", team, "Ben@example.com");
  const other = await invite(db, "ada", team, "somebody@example.com");
  expect(await takeOut(db, "ada", of("ben"))).toBe(true);
  expect(await join(db, "ben", old!)).toBeNull();
  expect((await db.select().from(invitations)).map(({ id }) => id)).toEqual([other!]);
});

test("a team is handed over, and it never stands without an owner", async () => {
  await expect(takeOut(db, "ada", of("ada"))).rejects.toThrow("lastOwner");
  await expect(setRole(db, "ada", of("ada"), "member")).rejects.toThrow("lastOwner");
  expect(await setRole(db, "ada", of("ben"), "owner")).toBe(true);
  expect(await setRole(db, "ada", of("ada"), "member")).toBe(true);
  expect(await roles()).toEqual({ ada: "member", ben: "owner", cleo: "member" });
  // She isn't an owner any more, so she can't take it back.
  expect(await setRole(db, "ada", of("ada"), "owner")).toBe(false);
  expect(await takeOut(db, "ada", of("ada"))).toBe(true);
  await expect(takeOut(db, "ben", of("ben"))).rejects.toThrow("lastOwner");
});

test("an invitation can be taken back, and the list never shows the secret in its link", async () => {
  const link = (await invite(db, "ada", team, "Eve@example.com"))!;
  const list = await invitationsOf(db, "ada", team);
  expect(list.map(({ email }) => email)).toEqual(["eve@example.com"]);
  expect(JSON.stringify(list)).not.toContain(link);
  expect(await cancelInvitation(db, "ada", team, "EVE@example.com")).toBe(true);
  expect(await join(db, "eve", link)).toBeNull();
  await invite(db, "ada", team, "old@example.com");
  await db.update(invitations).set({ expiresAt: new Date(0) });
  expect(await invitationsOf(db, "ada", team)).toEqual([]);
});

test("a deleted team takes what is its own, and nothing of another one", async () => {
  await createProject(db, "ada", team, "Poster");
  expect(await renameTeam(db, "ada", team, "Press")).toBe(true);
  expect((await teamsOf(db, "ben")).map(({ name }) => name)).toEqual(["Press"]);
  expect(await deleteTeam(db, "ada", team)).toBe(true);
  expect([await db.$count(teams), await db.$count(teamMembers), await db.$count(teamProjects)]).toEqual([1, 1, 0]);
  expect(await roleIn(db, "ada", team)).toBeNull();
  expect(await deleteTeam(db, "ada", team)).toBe(false);
});
