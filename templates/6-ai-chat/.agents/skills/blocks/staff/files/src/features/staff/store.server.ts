import { and, desc, eq, exists, ilike, inArray, or } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { halt } from "../account/acting.server.ts";
import { session, user } from "../account/tables.server.ts";
import { historyOf, note } from "../history/store.server.ts";
import { isPerson, type Reason } from "./input.ts";
import { staff, suspensions } from "./tables.server.ts";

/** A row in `staff` and the second step turned on. Who turns it off is staff no longer, until it is on again. */
const onDuty = (db: Db, id: string) =>
  db
    .select({ id: staff.id })
    .from(staff)
    .innerJoin(user, eq(user.id, staff.id))
    .where(and(eq(staff.id, id), user.twoFactorEnabled));

/** For the `where` of every query that only staff may ask. */
export const asStaff = (db: Db, id: string) => exists(onDuty(db, id));

/** For the menu and the guard of the pages. The queries below ask again. */
export const isStaff = async (db: Db, id: string) => (await onDuty(db, id)).length > 0;

const literal = (text: string) => text.replace(/[\\%_]/g, "\\$&");

/** What staff see of somebody. */
const seen = {
  id: user.id,
  name: user.name,
  email: user.email,
  confirmed: user.emailVerified,
  createdAt: user.createdAt,
  suspended: suspensions.reason,
};
/** So many people are on the page. A search finds the others. */
export const PEOPLE = 50;

/** The newest accounts, or those whose name or address has `q` in it. Empty for everybody who isn't staff. */
export const people = (db: Db, staffId: string, q = "") =>
  db
    .select(seen)
    .from(user)
    .leftJoin(suspensions, eq(suspensions.id, user.id))
    .where(
      and(
        asStaff(db, staffId),
        q ? or(ilike(user.name, `%${literal(q)}%`), ilike(user.email, `%${literal(q)}%`)) : undefined,
      ),
    )
    .orderBy(desc(user.createdAt), desc(user.id))
    .limit(PEOPLE);

/** One person and what happened to them. Null for everybody who isn't staff, as for somebody who doesn't exist. */
export async function personPage(db: Db, staffId: string, id: string) {
  if (!isPerson(id)) return null;
  const [person] = await db
    .select({ ...seen, since: suspensions.createdAt })
    .from(user)
    .leftJoin(suspensions, eq(suspensions.id, user.id))
    .where(and(eq(user.id, id), asStaff(db, staffId)));
  if (!person) return null;
  const lines = await historyOf(db, `user:${id}`);
  const who = lines.flatMap((line) => (line.who.startsWith("user:") ? [line.who.slice(5)] : []));
  const names = new Map(
    (await db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, who))).map((one) => [
      `user:${one.id}`,
      one.name,
    ]),
  );
  return {
    ...person,
    isStaff: await isStaff(db, id),
    history: lines.map(({ id: line, who: by, did, more, createdAt }) => ({
      id: line,
      // Null: their account is gone. A service stands there with its own name.
      by: by.startsWith("user:") ? (names.get(by) ?? null) : by,
      did,
      reason: typeof more?.reason === "string" ? more.reason : null,
      createdAt,
    })),
  };
}

/** Ends every session and stops the next login. False when nothing happened. Staff can't be suspended. */
export const suspend = (db: Db, staffId: string, userId: string, reason: Reason) =>
  db.transaction(async (tx) => {
    if (!(await isStaff(tx, staffId)) || (await isStaff(tx, userId))) return false;
    // The strong lock: a login that is just being written has to end first, so its session is there to be deleted.
    const found = await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("update");
    if (found.length === 0) return false;
    const now = await tx.insert(suspensions).values({ id: userId, reason }).onConflictDoNothing().returning();
    if (now.length === 0) return false;
    await tx.delete(session).where(eq(session.userId, userId));
    await halt(tx, userId);
    await note(tx, { who: `user:${staffId}`, did: "suspend", about: `user:${userId}`, more: { reason } });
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
