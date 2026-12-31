import { and, asc, count, eq, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { user } from "../account/tables.server.ts";
import { threads } from "../chat/tables.server.ts";
import type { Tool } from "../chat/tool.server.ts";
import { members } from "./tables.server.ts";
import type { Member } from "./member.ts";

const MOST = 30;

const mine = (userId: string, id: string) => and(eq(members.userId, userId), eq(members.id, id));

export const listMembers = (db: Db, userId: string) =>
  db.select().from(members).where(eq(members.userId, userId)).orderBy(asc(members.name));

export async function findMember(db: Db, userId: string, name: string) {
  const [row] = await db
    .select()
    .from(members)
    .where(and(eq(members.userId, userId), sql`lower(${members.name}) = lower(${name})`));
  return row;
}

/** With an id it changes that one. */
export const saveMember = (db: Db, userId: string, { model, ...member }: Member, id?: string) =>
  db.transaction(async (tx) => {
    // One change at a time for each person, so two of them can't both find a free place.
    await tx.select().from(user).where(eq(user.id, userId)).for("no key update");
    const same = await findMember(tx, userId, member.name);
    if (same && same.id !== id) throw new Expected("memberTaken");
    const values = { ...member, model: model || null };
    if (id) {
      await tx.update(members).set(values).where(mine(userId, id));
      return;
    }
    const [{ n }] = (await tx.select({ n: count() }).from(members).where(eq(members.userId, userId))) as [
      { n: number },
    ];
    if (n >= MOST) throw new Expected("teamFull");
    await tx.insert(members).values({ userId, ...values });
  });

export const deleteMember = (db: Db, userId: string, id: string) => db.delete(members).where(mine(userId, id));

/** The members a conversation has not heard of yet. See runs/begin.server.ts. */
export async function introduce(tx: Tx, userId: string, heard: string) {
  const all = await listMembers(tx, userId);
  const fresh = all.filter(({ id }) => !heard.includes(id));
  return fresh.length ? { tool: "see_team", result: JSON.stringify({ team: fresh.map(shown) }) } : undefined;
}

export const shown = ({ id, name, about }: typeof members.$inferSelect) => ({ id, name, about });

/** The tools of a helper: the ones its person chose for it, and without a choice only those that read. Never one that
 * belongs to the assistant itself, or a helper could hire helpers and decide what is remembered. */
export const toolsOfHelper = (all: Record<string, Tool>, chosen?: string[]) =>
  Object.fromEntries(
    Object.entries(all).filter(([name, t]) => !t.own && (chosen ? chosen.includes(name) : t.risk === "read")),
  );

/** Whose conversation it is: undefined for one with the person, and the tools of a helper otherwise. */
export async function helperIn(db: Db, userId: string, threadId: string) {
  const [thread] = await db.select({ helper: threads.helper }).from(threads).where(eq(threads.id, threadId));
  if (thread?.helper == null) return undefined;
  const member = thread.helper ? await findMember(db, userId, thread.helper) : undefined;
  // A member that is gone can do no more than any other helper.
  return { tools: member?.tools };
}
