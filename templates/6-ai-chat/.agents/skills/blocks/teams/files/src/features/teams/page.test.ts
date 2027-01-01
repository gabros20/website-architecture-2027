import { beforeEach, expect, spyOn, test } from "bun:test";
import { eq } from "drizzle-orm";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { limits } from "../limits/tables.server.ts";
import { invitationPage, sendInvitation, teamPage } from "./page.server.ts";
import { createTeam, join, teamsOf } from "./store.server.ts";
import { invitations, teams } from "./tables.server.ts";

const db = await openPglite("memory");
const person = (id: string, emailVerified = true) => ({
  id,
  name: `${id} Quill`,
  email: `${id}@example.com`,
  emailVerified,
});
beforeEach(async () => {
  await db.delete(teams);
  await db.delete(limits);
  await db.delete(user);
  await db.insert(user).values([person("ada"), person("bob"), person("eve"), person("new", false)]);
});
const to = (team: string, name = "bob") => ({ team, email: `${name}@example.com`, locale: "en" as const });
/** Sends one and gives the text of the mail. */
async function mailed(run: () => Promise<void>) {
  const log = spyOn(console, "info").mockImplementation(() => undefined);
  await run();
  const text = log.mock.calls.flat().join("\n");
  log.mockRestore();
  return text;
}
const idIn = (mail: string) => /\/join\/([\w-]+)/.exec(mail)![1]!;

test("the same form sent twice is one team, and the id of somebody else's team makes none", async () => {
  const id = crypto.randomUUID();
  await createTeam(db, "ada", "Roofers", id);
  expect(await createTeam(db, "ada", "Roofers", id)).toMatchObject({ id });
  expect(await teamsOf(db, "ada")).toHaveLength(1);
  await expect(createTeam(db, "eve", "Mine", id)).rejects.toThrow("failed");
  expect(await teamsOf(db, "eve")).toEqual([]);
});

test("nobody outside gets the page of a team, and an address that is no id is no error", async () => {
  const { id } = await createTeam(db, "ada", "Roofers");
  expect(await teamPage(db, "ada", id)).toMatchObject({ name: "Roofers", role: "owner", members: [{ id: "ada" }] });
  expect(await teamPage(db, "eve", id)).toBeNull();
  expect(await teamPage(db, "ada", "'; drop")).toBeNull();
  expect(await invitationPage(db, "ada", "'; drop")).toEqual({ state: "over" });
});

test("the mail names neither the team nor a person, and only the right account hears which team it is", async () => {
  const { id: team } = await createTeam(db, "ada", "Visit evil.example now");
  const mail = await mailed(() => sendInvitation(db, "ada", to(team)));
  expect(mail).not.toContain("evil");
  expect(mail).not.toContain("Quill");
  const id = idIn(mail);
  expect(await invitationPage(db, "bob", id)).toMatchObject({ state: "open", team: { id: team } });
  expect(await invitationPage(db, "eve", id)).toEqual({ state: "elsewhere" });
  await db.update(user).set({ emailVerified: false }).where(eq(user.id, "bob"));
  expect(await invitationPage(db, "bob", id)).toEqual({ state: "unconfirmed" });
  await db.update(user).set({ emailVerified: true }).where(eq(user.id, "bob"));
  await join(db, "bob", id);
  expect(await invitationPage(db, "bob", id)).toEqual({ state: "over" });
});

test("somebody who is in the team already is told so", async () => {
  const { id: team } = await createTeam(db, "ada", "Roofers");
  const id = idIn(await mailed(() => sendInvitation(db, "ada", to(team, "ada"))));
  expect(await invitationPage(db, "ada", id)).toMatchObject({ state: "in", team: { name: "Roofers" } });
});

test("only an owner sends invitations, and not without end", async () => {
  const { id: team } = await createTeam(db, "ada", "Roofers");
  await expect(sendInvitation(db, "eve", to(team))).rejects.toThrow("changed");
  await mailed(async () => {
    for (let i = 0; i < 50; i++) await sendInvitation(db, "ada", to(team));
  });
  await expect(sendInvitation(db, "ada", to(team))).rejects.toThrow("tooManyInvitations");
  expect(await db.$count(invitations)).toBe(1);
});
