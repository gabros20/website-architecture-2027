import { and, desc, eq, exists, ilike, or } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { halt } from "../account/acting.server.ts";
import { session, user } from "../account/tables.server.ts";
import { note } from "../history/store.server.ts";
import { staff, suspensions } from "./tables.server.ts";

/** For the `where` of every query that only staff may ask. */
export const asStaff = (db: Db, id: string) => exists(db.select().from(staff).where(eq(staff.id, id)));

/** For the menu and the guard of the pages. The queries below ask again. */
export const isStaff = async (db: Db, id: string) => (await db.$count(staff, eq(staff.id, id))) > 0;

const literal = (text: string) => text.replace(/[\\%_]/g, "\\$&");

/** The newest accounts, or those whose name or address has `q` in it. Empty for everybody who isn't staff. */
export const people = (db: Db, staffId: string, q = "") =>
  db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      confirmed: user.emailVerified,
      createdAt: user.createdAt,
      suspended: suspensions.reason,
    })
    .from(user)
    .leftJoin(suspensions, eq(suspensions.id, user.id))
    .where(
      and(
        asStaff(db, staffId),
        q ? or(ilike(user.name, `%${literal(q)}%`), ilike(user.email, `%${literal(q)}%`)) : undefined,
      ),
    )
    .orderBy(desc(user.createdAt), desc(user.id))
    .limit(50);

/** Ends every session and stops the next login. False when nothing happened. Staff can't be suspended. */
export const suspend = (db: Db, staffId: string, userId: string, reason: string) =>
  db.transaction(async (tx) => {
    if (!(await isStaff(tx, staffId)) || (await isStaff(tx, userId))) return false;
    // The strong lock: a login that is just being written has to end first, so its session is there to be deleted.
    const found = await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("update");
    if (found.length === 0) return false;
    const now = await tx.insert(suspensions).values({ id: userId, reason }).onConflictDoNothing().returning();
    if (now.length === 0) return false;
    await tx.delete(session).where(eq(session.userId, userId));
    await halt(tx, userId);
    await note(tx, { who: `user:${staffId}`, did: "suspend", about: `user:${userId}` });
    return true;
  });

export const restore = (db: Db, staffId: string, userId: string) =>
  db.transaction(async (tx) => {
    const gone = await tx
      .delete(suspensions)
      .where(and(eq(suspensions.id, userId), asStaff(tx, staffId)))
      .returning();
    if (gone.length === 0) return false;
    await note(tx, { who: `user:${staffId}`, did: "restore", about: `user:${userId}` });
    return true;
  });
