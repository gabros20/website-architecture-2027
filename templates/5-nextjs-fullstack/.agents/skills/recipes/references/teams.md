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
| Adds itself to | `server/leaving.ts` |
| Tests | `src/features/teams/race.test.ts`, `src/features/teams/store.test.ts` |

## Where it stops

- There are no pages. Here are the tables, the queries and the invitation.
- Nobody can leave a team, be removed or become an owner yet. An account can be deleted: a team that only this person is in goes too, and the only owner of a team with others has to stay. `onlyOwnedBy` says which teams those are, for a sentence on the account page.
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
import { and, asc, eq, exists, gt, ne, notExists, type SQL, sql } from "drizzle-orm";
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

/** The teams with others in them that nobody else owns. They would be left without an owner. */
export function onlyOwnedBy(db: Db, userId: string) {
  const others = alias(members, "others");
  const inIt = (more?: SQL) =>
    db
      .select({ one: sql`1` })
      .from(others)
      .where(and(eq(others.teamId, teams.id), ne(others.userId, userId), more));
  return db
    .select({ id: teams.id, name: teams.name })
    .from(members)
    .innerJoin(teams, eq(teams.id, members.teamId))
    .where(
      and(
        eq(members.userId, userId),
        eq(members.role, "owner"),
        exists(inIt()),
        notExists(inIt(eq(others.role, "owner"))),
      ),
    );
}
```

```ts title="src/features/teams/leaving.server.ts"
import { and, asc, eq, inArray, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { onlyOwnedBy } from "./store.server.ts";
import { members, teams } from "./tables.server.ts";

/** Before an account is deleted. A team with others in it needs another owner first. One with nobody else goes too. */
export const leaveTeams = (db: Db, userId: string) =>
  db.transaction(async (tx) => {
    const owned = tx
      .select({ id: members.teamId })
      .from(members)
      .where(and(eq(members.userId, userId), eq(members.role, "owner")));
    // Two owners can leave at the same moment. The second one waits here, and then finds nobody else.
    await tx.select({ id: teams.id }).from(teams).where(inArray(teams.id, owned)).orderBy(asc(teams.id)).for("update");
    if ((await onlyOwnedBy(tx, userId)).length > 0) throw new Expected("lastOwner");
    const left = await tx.delete(members).where(eq(members.userId, userId)).returning({ id: members.teamId });
    const others = alias(members, "others");
    const somebody = tx
      .select({ one: sql`1` })
      .from(others)
      .where(eq(others.teamId, teams.id));
    const ids = left.map(({ id }) => id);
    if (ids.length) await tx.delete(teams).where(and(inArray(teams.id, ids), notExists(somebody)));
  });
```

```ts into="src/words/en.ts" after="  problems: {"
    lastOwner: "You're the only owner of a team that others are in. Make somebody else an owner first.",
```

```ts into="src/words/hu.ts" after="  problems: {"
    lastOwner: "Egy csapatnak te vagy az egyetlen tulajdonosa, és mások is tagjai. Előbb tegyél meg valaki mást tulajdonosnak.",
```

```ts title="src/features/teams/store.test.ts"
import { beforeAll, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { leave } from "../account/acting.server.ts";
import { user } from "../account/tables.server.ts";
import { members, teams } from "./tables.server.ts";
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

test("the last owner can't leave the others behind, and a team without others goes too", async () => {
  expect((await onlyOwnedBy(db, ada.id)).map((one) => one.id)).toEqual([team]);
  expect(await onlyOwnedBy(db, ben.id)).toEqual([]);
  // The same way as when the account is deleted.
  const own = await createTeam(db, ada.id, "Only hers");
  const said = await leave(db, ada.id).catch((error: unknown) => (error as Error).message);
  expect(said).toBe("lastOwner");
  expect(await roleIn(db, ada.id, own.id)).toBe("owner");

  await db.update(members).set({ role: "owner" }).where(eq(members.userId, ben.id));
  await leave(db, ada.id);
  expect((await teamsOf(db, ben.id)).map((one) => one.name)).toEqual(["Print"]);
  expect(await db.$count(teams, eq(teams.id, own.id))).toBe(0);
  expect(await leave(db, ben.id)).toBeUndefined();
  expect(await db.$count(teams, eq(teams.id, team))).toBe(0);
});
```

```ts title="src/features/teams/race.test.ts"
// Two owners leave at the same moment. The Postgres inside the tests has one connection, so this needs a real, empty one:
// RACE_URL=postgres://… bun test teams/race. Run it after a change in leaving.server.ts.
import { expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "../../server/schema.ts";
import { user } from "../account/tables.server.ts";
import { leaveTeams } from "./leaving.server.ts";
import { createTeam } from "./store.server.ts";
import { members, teams } from "./tables.server.ts";

const url = process.env.RACE_URL;

test.skipIf(!url)("of two owners who leave together one stays, and the team keeps an owner", async () => {
  const client = postgres(url!, { max: 20, onnotice: () => {} });
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  for (let round = 0; round < 20; round++) {
    const [a, b, c] = ["a", "b", "c"].map((name) => `${name}-${crypto.randomUUID()}`) as [string, string, string];
    await db.insert(user).values([a, b, c].map((id) => ({ id, name: id, email: `${id}@example.com` })));
    const team = await createTeam(db, a, "Print");
    await db.insert(members).values([
      { teamId: team.id, userId: b, role: "owner" },
      { teamId: team.id, userId: c, role: "member" },
    ]);
    const said = await Promise.allSettled([leaveTeams(db, a), leaveTeams(db, b)]);
    expect(said.map(({ status }) => status).toSorted()).toEqual(["fulfilled", "rejected"]);
  }
  expect(await db.$count(teams)).toBe(20);
  await client.end();
});
```
