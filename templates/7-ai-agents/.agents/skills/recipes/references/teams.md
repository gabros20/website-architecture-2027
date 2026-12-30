# Teams

Several people share data: companies, workspaces, clubs, families. The team owns the data, a member only reaches it.

- Everything a team owns has a `team_id` and no owner of its own. Then it stays when a person leaves.
- Every query asks for the team **and** the person. There is no "is this my team" question to forget.
- Put the team into the address (`/t/<id>/…`), not into the session. Two tabs can then show two teams.
- An invitation goes to an address, so connect mail first. Without it nobody proves that an address is theirs.

## What is in it

| | |
| --- | --- |
| Used by | [lists](lists.md), [public-api](public-api.md) |
| Pages | none |
| Tables | `invitations`, `members`, `projects`, `teams` |
| To call from your code | `createProject`, `createTeam`, `inTeam`, `invite`, `join`, `onlyOwnedBy`, `renameProject`, `roleIn`, `teamsOf` |
| Tests | `src/features/teams/store.test.ts` |

## Where it stops

- There are no pages. Here are the tables, the queries and the invitation.
- Nobody can leave a team, be removed or become an owner yet. `onlyOwnedBy` says which teams would be left alone.
- There are two roles. More than two, or permissions that customers define themselves? Look at the `organization` plugin of Better Auth. Call it on the server and keep its addresses out of `authCalls`. Company logins (SAML, OIDC) are its `sso` plugin.
- Paying for places isn't here. Count the members against a right from [access.md](access.md), with the owner `team:<id>`.

## Build on it

- **Something of yours that a team owns:** take `projects` as the pattern. `team_id`, an index that begins with it, and `inTeam` in every `where`.
- **Leaving and removing** are a `delete` in `members` that never takes the last owner. Lock the row of the team first, or two owners leave at the same moment.
- **What only owners may do** asks for the role in the query, as `invite` does.
- **Keep:** the person is in every query. A test with somebody from another team comes first.

## The code

```ts title="src/features/teams/tables.server.ts"
import { index, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created, updated } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";

export const teams = pgTable("teams", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  createdAt: created,
});

const ofTeam = () =>
  uuid("team_id")
    .notNull()
    .references(() => teams.id, { onDelete: "cascade" });

export const members = pgTable(
  "members",
  {
    teamId: ofTeam(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text({ enum: ["owner", "member"] }).notNull(),
    createdAt: created,
  },
  (t) => [primaryKey({ columns: [t.userId, t.teamId] }), index().on(t.teamId)],
);

/** The id is the secret in the link. One invitation per address and team. */
export const invitations = pgTable("invitations", {
  id: uuid().primaryKey().defaultRandom(),
  teamId: ofTeam(),
  email: text().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/** An example of something a team owns. */
export const projects = pgTable(
  "projects",
  {
    id: uuid().primaryKey().defaultRandom(),
    teamId: ofTeam(),
    name: text().notNull(),
    createdAt: created,
    updatedAt: updated,
  },
  (t) => [index().on(t.teamId, t.createdAt, t.id)],
);
```

```ts title="src/features/teams/store.server.ts"
import { and, asc, eq, exists, gt, ne, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "../../server/db.server.ts";
import { invitations, members, projects, teams } from "./tables.server.ts";

/** Somebody makes a team and owns it. */
export const createTeam = (db: Db, userId: string, name: string) =>
  db.transaction(async (tx) => {
    const [team] = await tx.insert(teams).values({ name }).returning();
    await tx.insert(members).values({ teamId: team!.id, userId, role: "owner" });
    return team!;
  });

export const teamsOf = (db: Db, userId: string) =>
  db
    .select({ id: teams.id, name: teams.name, role: members.role })
    .from(members)
    .innerJoin(teams, eq(teams.id, members.teamId))
    .where(eq(members.userId, userId))
    .orderBy(asc(teams.name));

/** Put this into the `where` of every query for something a team owns. */
export const inTeam = (db: Db, userId: string, teamId: string) =>
  exists(
    db
      .select({ one: sql`1` })
      .from(members)
      .where(and(eq(members.userId, userId), eq(members.teamId, teamId))),
  );

/** "owner", "member", or null for somebody outside. */
export async function roleIn(db: Db, userId: string, teamId: string) {
  const [row] = await db
    .select({ role: members.role })
    .from(members)
    .where(and(eq(members.userId, userId), eq(members.teamId, teamId)));
  return row?.role ?? null;
}

/** Null for somebody outside the team. */
export async function createProject(db: Db, userId: string, teamId: string, name: string) {
  if (!(await roleIn(db, userId, teamId))) return null;
  const [made] = await db.insert(projects).values({ teamId, name }).returning();
  return made!;
}

/** False when there is no such project in a team of this person. */
export async function renameProject(
  db: Db,
  userId: string,
  { teamId, id }: { teamId: string; id: string },
  name: string,
) {
  const done = await db
    .update(projects)
    .set({ name })
    .where(and(eq(projects.id, id), eq(projects.teamId, teamId), inTeam(db, userId, teamId)))
    .returning({ id: projects.id });
  return done.length === 1;
}

const WEEK = 7 * 24 * 3600_000;

/** Only owners invite. Send the id with `sendMail`, in a link to a page with a button. */
export async function invite(db: Db, ownerId: string, teamId: string, email: string) {
  if ((await roleIn(db, ownerId, teamId)) !== "owner") return null;
  const [made] = await db
    .insert(invitations)
    .values({ teamId, email: email.toLowerCase(), expiresAt: new Date(Date.now() + WEEK) })
    .returning();
  return made!.id;
}

/** Works once, and only for the address it was sent to. Returns the team. */
export const join = (db: Db, person: { id: string; email: string }, invitationId: string) =>
  db.transaction(async (tx) => {
    const [used] = await tx
      .delete(invitations)
      .where(
        and(
          eq(invitations.id, invitationId),
          eq(invitations.email, person.email.toLowerCase()),
          gt(invitations.expiresAt, new Date()),
        ),
      )
      .returning();
    if (!used) return null;
    await tx.insert(members).values({ teamId: used.teamId, userId: person.id, role: "member" }).onConflictDoNothing();
    return used.teamId;
  });

/** The teams that nobody else owns. Ask this in `beforeLeaving` (auth.server.ts), or they are left without an owner. */
export function onlyOwnedBy(db: Db, userId: string) {
  const others = alias(members, "others");
  return db
    .select({ id: teams.id, name: teams.name })
    .from(members)
    .innerJoin(teams, eq(teams.id, members.teamId))
    .where(
      and(
        eq(members.userId, userId),
        eq(members.role, "owner"),
        notExists(
          db
            .select({ one: sql`1` })
            .from(others)
            .where(and(eq(others.teamId, teams.id), eq(others.role, "owner"), ne(others.userId, userId))),
        ),
      ),
    );
}
```

```ts title="src/features/teams/store.test.ts"
import { beforeAll, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import {
  createProject,
  createTeam,
  invite,
  join,
  onlyOwnedBy,
  renameProject,
  roleIn,
  teamsOf,
} from "./store.server.ts";

const ada = { id: "ada", name: "Ada", email: "ada@example.com" };
const ben = { id: "ben", name: "Ben", email: "ben@example.com" };
const eve = { id: "eve", name: "Eve", email: "eve@example.com" };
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
  expect(await renameProject(db, eve.id, { teamId: team, id: project.id }, "Mine now")).toBe(false);
  // Naming a team of her own does not help either.
  const hers = await createTeam(db, eve.id, "Eve");
  expect(await renameProject(db, eve.id, { teamId: hers.id, id: project.id }, "Mine now")).toBe(false);
  expect(await renameProject(db, ada.id, { teamId: team, id: project.id }, "Big poster")).toBe(true);
});

test("an invitation works once, for its own address", async () => {
  expect(await invite(db, eve.id, team, "friend@example.com")).toBeNull();
  const link = (await invite(db, ada.id, team, "Ben@Example.com"))!;
  expect(await join(db, eve, link)).toBeNull();
  expect(await join(db, ben, link)).toBe(team);
  expect(await join(db, ben, link)).toBeNull();
  expect(await roleIn(db, ben.id, team)).toBe("member");
  expect((await teamsOf(db, ben.id)).map((one) => one.name)).toEqual(["Print"]);
});

test("a team that would lose its last owner is known", async () => {
  expect((await onlyOwnedBy(db, ada.id)).map((one) => one.id)).toEqual([team]);
  expect(await onlyOwnedBy(db, ben.id)).toEqual([]);
});
```
