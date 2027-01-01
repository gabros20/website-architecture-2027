import { and, asc, eq, exists, gt, lte, ne, notExists, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Expected } from "../../lib/expected.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { user } from "../account/tables.server.ts";
import { invitations, teamMembers, teams } from "./tables.server.ts";

/** Somebody makes a team and owns it. With an `id` from the browser the same form sent twice is one team. */
export const createTeam = (db: Db, userId: string, name: string, id: string = crypto.randomUUID()) =>
  db.transaction(async (tx) => {
    const [team] = await tx.insert(teams).values({ id, name }).onConflictDoNothing().returning();
    if (team) {
      await tx.insert(teamMembers).values({ teamId: id, userId, role: "owner" });
      return team;
    }
    const [known] = await tx
      .select()
      .from(teams)
      .where(and(eq(teams.id, id), inTeam(tx, userId, id)));
    // The id of somebody else's team.
    if (!known) throw new Expected("failed");
    return known;
  });

export const teamsOf = (db: Db, userId: string) =>
  db
    .select({ id: teams.id, name: teams.name, role: teamMembers.role })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .where(eq(teamMembers.userId, userId))
    .orderBy(asc(teams.name));

/** Put this into the `where` of every query for something a team owns. With "owner" only for whoever owns the team. */
export const inTeam = (db: Db | Tx, userId: string, teamId: string, role?: "owner") =>
  exists(
    db
      .select({ one: sql`1` })
      .from(teamMembers)
      .where(
        and(
          eq(teamMembers.userId, userId),
          eq(teamMembers.teamId, teamId),
          role ? eq(teamMembers.role, role) : undefined,
        ),
      ),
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
export async function heldRole(tx: Tx, userId: string, teamId: string) {
  const [row] = await tx
    .select({ role: teamMembers.role })
    .from(teamMembers)
    .where(and(eq(teamMembers.userId, userId), eq(teamMembers.teamId, teamId)))
    .for("share");
  return row?.role ?? null;
}

/** One change of who is in a team after the other, or two owners leave at the same moment. Whoever only adds something that
 * the team owns doesn't wait for this. */
export const lock = (tx: Tx, teamId: string) =>
  tx.select({ id: teams.id }).from(teams).where(eq(teams.id, teamId)).for("no key update");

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
    const [invited] = await tx
      .select({ teamId: invitations.teamId })
      .from(invitations)
      .where(eq(invitations.id, invitationId));
    // Its only member may be leaving now, and the team with them.
    if (invited) await lock(tx, invited.teamId);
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
