import { and, asc, eq, inArray, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
import { onlyOwnedBy } from "./store.server.ts";
import { teamMembers, teams } from "./tables.server.ts";

/** Before an account is deleted. A team with others in it needs another owner first. One with nobody else goes too. */
export const leaveTeams = (db: Db, userId: string) =>
  db.transaction(async (tx) => {
    const owned = tx
      .select({ id: teamMembers.teamId })
      .from(teamMembers)
      .where(and(eq(teamMembers.userId, userId), eq(teamMembers.role, "owner")));
    // Two owners can leave at the same moment. The second one waits here, and then finds nobody else.
    await tx
      .select({ id: teams.id })
      .from(teams)
      .where(inArray(teams.id, owned))
      .orderBy(asc(teams.id))
      .for("no key update");
    if ((await onlyOwnedBy(tx, userId)).length > 0) throw new Expected("lastOwner");
    const left = await tx
      .delete(teamMembers)
      .where(eq(teamMembers.userId, userId))
      .returning({ id: teamMembers.teamId });
    const others = alias(teamMembers, "others");
    const somebody = tx
      .select({ one: sql`1` })
      .from(others)
      .where(eq(others.teamId, teams.id));
    const ids = left.map(({ id }) => id);
    if (ids.length) await tx.delete(teams).where(and(inArray(teams.id, ids), notExists(somebody)));
  });
