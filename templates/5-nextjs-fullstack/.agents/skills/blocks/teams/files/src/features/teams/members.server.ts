import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { user } from "../account/tables.server.ts";
import { inTeam, lock, roleIn } from "./store.server.ts";
import { invitations, teamMembers, teams } from "./tables.server.ts";

// Who is in a team, and how that changes. Everything here gives false or nothing to somebody who may not.

/** Everybody in it, for everybody in it. */
export const membersOf = (db: Db, userId: string, teamId: string) =>
  db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: teamMembers.role,
      since: teamMembers.createdAt,
    })
    .from(teamMembers)
    .innerJoin(user, eq(user.id, teamMembers.userId))
    .where(and(eq(teamMembers.teamId, teamId), inTeam(db, userId, teamId)))
    .orderBy(asc(user.name), asc(user.id));

interface Member {
  teamId: string;
  userId: string;
}
/** The one that it is about, who isn't the one who asks. */
const is = (member: Member) => and(eq(teamMembers.teamId, member.teamId), eq(teamMembers.userId, member.userId));

/** Takes everything back when nobody owns the team any more. */
async function needsOwner(tx: Tx, teamId: string) {
  const owners = and(eq(teamMembers.teamId, teamId), eq(teamMembers.role, "owner"));
  if (!(await tx.$count(teamMembers, owners))) throw new Expected("lastOwner");
}

/** An owner makes somebody in the team an owner or a member, themselves too. To hand a team over, first make somebody
 * else an owner. */
export const setRole = (db: Db, ownerId: string, member: Member, role: "owner" | "member") =>
  db.transaction(async (tx) => {
    await lock(tx, member.teamId);
    if ((await roleIn(tx, ownerId, member.teamId)) !== "owner") return false;
    const done = await tx.update(teamMembers).set({ role }).where(is(member)).returning({ id: teamMembers.userId });
    await needsOwner(tx, member.teamId);
    return done.length === 1;
  });

/** An owner takes somebody out, and everybody may take out themselves: that is leaving. */
export const takeOut = (db: Db, byId: string, member: Member) =>
  db.transaction(async (tx) => {
    await lock(tx, member.teamId);
    if (byId !== member.userId && (await roleIn(tx, byId, member.teamId)) !== "owner") return false;
    const gone = await tx.delete(teamMembers).where(is(member)).returning({ id: teamMembers.userId });
    if (!gone.length) return false;
    await needsOwner(tx, member.teamId);
    // An invitation that is still on its way would bring them back.
    const address = tx
      .select({ email: sql`lower(${user.email})` })
      .from(user)
      .where(eq(user.id, member.userId));
    await tx.delete(invitations).where(and(eq(invitations.teamId, member.teamId), inArray(invitations.email, address)));
    return true;
  });

/** Who was invited and hasn't come yet, for an owner. The id isn't in it: whoever has that has the link. */
export const invitationsOf = (db: Db, ownerId: string, teamId: string) =>
  db
    .select({ email: invitations.email, expiresAt: invitations.expiresAt })
    .from(invitations)
    .where(
      and(eq(invitations.teamId, teamId), gt(invitations.expiresAt, new Date()), inTeam(db, ownerId, teamId, "owner")),
    )
    .orderBy(asc(invitations.email));

export async function cancelInvitation(db: Db, ownerId: string, teamId: string, email: string) {
  const gone = await db
    .delete(invitations)
    .where(
      and(
        eq(invitations.teamId, teamId),
        eq(invitations.email, email.toLowerCase()),
        inTeam(db, ownerId, teamId, "owner"),
      ),
    )
    .returning({ id: invitations.id });
  return gone.length === 1;
}

export async function renameTeam(db: Db, ownerId: string, teamId: string, name: string) {
  const done = await db
    .update(teams)
    .set({ name })
    .where(and(eq(teams.id, teamId), inTeam(db, ownerId, teamId, "owner")))
    .returning({ id: teams.id });
  return done.length === 1;
}

/** With everything it owns, and there is no way back. */
export async function deleteTeam(db: Db, ownerId: string, teamId: string) {
  const gone = await db
    .delete(teams)
    .where(and(eq(teams.id, teamId), inTeam(db, ownerId, teamId, "owner")))
    .returning({ id: teams.id });
  return gone.length === 1;
}
