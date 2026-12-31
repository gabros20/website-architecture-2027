import { and, eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { csvOf } from "../lists/csv.ts";
import { contains, type ListSearch, newest, older, pageOf } from "../lists/page.server.ts";
import { heldRole, inTeam } from "./store.server.ts";
import { teamProjects } from "./tables.server.ts";

// The example of something that a team owns: made, changed, listed and exported. Copy this file for yours.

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

/** One page, newest first. Empty for somebody outside the team. */
export async function projectsOf(db: Db, userId: string, teamId: string, { after, q }: ListSearch = {}, size = 50) {
  const { id, name, createdAt } = teamProjects;
  const rows = await db
    .select({ id, name, createdAt })
    .from(teamProjects)
    .where(
      and(eq(teamProjects.teamId, teamId), inTeam(db, userId, teamId), older(createdAt, id, after), contains(name, q)),
    )
    .orderBy(...newest(createdAt, id))
    .limit(size + 1);
  return pageOf(rows, size);
}

/** Every project as a file. Answer with `csvAnswer("projects", exportProjects(…))`. */
export const exportProjects = (db: Db, userId: string, teamId: string) =>
  csvOf(
    ["Name", "Created"],
    (after) => projectsOf(db, userId, teamId, { after }, 500),
    (row) => [row.name, row.createdAt],
  );
