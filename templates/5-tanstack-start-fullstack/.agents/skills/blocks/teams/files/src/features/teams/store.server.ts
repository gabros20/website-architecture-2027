import { and, asc, eq, exists, gt, lte, ne, notExists, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "../../server/db.server.ts";
import { user } from "../account/tables.server.ts";
import { invitations, teamMembers, teamProjects, teams } from "./tables.server.ts";

/** Somebody makes a team and owns it. */
export const createTeam = (db: Db, userId: string, name: string) =>
  db.transaction(async (tx) => {
    const [team] = await tx.insert(teams).values({ name }).returning();
    await tx.insert(teamMembers).values({ teamId: team!.id, userId, role: "owner" });
    return team!;
  });

export const teamsOf = (db: Db, userId: string) =>
  db
    .select({ id: teams.id, name: teams.name, role: teamMembers.role })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .where(eq(teamMembers.userId, userId))
    .orderBy(asc(teams.name));

/** Put this into the `where` of every query for something a team owns. */
export const inTeam = (db: Db, userId: string, teamId: string) =>
  exists(
    db
      .select({ one: sql`1` })
      .from(teamMembers)
      .where(and(eq(teamMembers.userId, userId), eq(teamMembers.teamId, teamId))),
  );

/** "owner", "member", or null for somebody outside. */
export async function roleIn(db: Db, userId: string, teamId: string) {
  const [row] = await db
    .select({ role: teamMembers.role })
    .from(teamMembers)
    .where(and(eq(teamMembers.userId, userId), eq(teamMembers.teamId, teamId)));
  return row?.role ?? null;
}

/** The role, and it stays like that until the end of the transaction: whoever takes them out has to wait. For something
 * new, because an `insert` has no `where` to put `inTeam` into. */
async function heldRole(tx: Db, userId: string, teamId: string) {
  const [row] = await tx
    .select({ role: teamMembers.role })
    .from(teamMembers)
    .where(and(eq(teamMembers.userId, userId), eq(teamMembers.teamId, teamId)))
    .for("share");
  return row?.role ?? null;
}

/** Null for somebody outside the team. */
export const createProject = (db: Db, userId: string, teamId: string, name: string) =>
  db.transaction(async (tx) => {
    if (!(await heldRole(tx, userId, teamId))) return null;
    const [made] = await tx.insert(teamProjects).values({ teamId, name }).returning();
    return made!;
  });

/** False when there is no such project in a team of this person. */
export async function renameProject(
  db: Db,
  userId: string,
  { teamId, id }: { teamId: string; id: string },
  name: string,
) {
  const done = await db
    .update(teamProjects)
    .set({ name })
    .where(and(eq(teamProjects.id, id), eq(teamProjects.teamId, teamId), inTeam(db, userId, teamId)))
    .returning({ id: teamProjects.id });
  return done.length === 1;
}

const WEEK = 7 * 24 * 3600_000;

/** Only owners invite. Send the id with `sendMail`, in a link to a page with a button. The link before this one stops. */
export const invite = (db: Db, ownerId: string, teamId: string, email: string) =>
  db.transaction(async (tx) => {
    if ((await heldRole(tx, ownerId, teamId)) !== "owner") return null;
    await tx.delete(invitations).where(lte(invitations.expiresAt, new Date()));
    const expiresAt = new Date(Date.now() + WEEK);
    const [made] = await tx
      .insert(invitations)
      .values({ teamId, email: email.toLowerCase(), expiresAt })
      .onConflictDoUpdate({
        target: [invitations.teamId, invitations.email],
        set: { id: sql`gen_random_uuid()`, expiresAt },
      })
      .returning();
    return made!.id;
  });

/** Works once, and only for an account with the address it was sent to, confirmed. Returns the team. */
export const join = (db: Db, userId: string, invitationId: string) =>
  db.transaction(async (tx) => {
    const [person] = await tx
      .select({ email: user.email })
      .from(user)
      .where(and(eq(user.id, userId), user.emailVerified));
    if (!person) return null;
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
    await tx.insert(teamMembers).values({ teamId: used.teamId, userId, role: "member" }).onConflictDoNothing();
    return used.teamId;
  });

/** The teams with others in them that nobody else owns. They would be left without an owner. */
export function onlyOwnedBy(db: Db, userId: string) {
  const others = alias(teamMembers, "others");
  const inIt = (more?: SQL) =>
    db
      .select({ one: sql`1` })
      .from(others)
      .where(and(eq(others.teamId, teams.id), ne(others.userId, userId), more));
  return db
    .select({ id: teams.id, name: teams.name })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .where(
      and(
        eq(teamMembers.userId, userId),
        eq(teamMembers.role, "owner"),
        exists(inIt()),
        notExists(inIt(eq(others.role, "owner"))),
      ),
    );
}
