import { and, count, desc, eq, ne } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { threads } from "../chat/tables.server.ts";
import { user } from "../account/tables.server.ts";
import type { Skill } from "./skill.ts";
import { skills } from "./tables.server.ts";

const MOST = 50;

const mine = (userId: string, id: string) => and(eq(skills.userId, userId), eq(skills.id, id));
const active = (userId: string) => and(eq(skills.userId, userId), eq(skills.state, "active"));

export const listSkills = (db: Db, userId: string) =>
  db
    .select({
      id: skills.id,
      name: skills.name,
      description: skills.description,
      text: skills.text,
      state: skills.state,
      strangers: skills.strangers,
      threadId: skills.threadId,
    })
    .from(skills)
    .where(eq(skills.userId, userId))
    .orderBy(desc(skills.createdAt), skills.id);

/** One change at a time for each person, so two of them can't both find a free place. */
const lock = (tx: Tx, userId: string) => tx.select().from(user).where(eq(user.id, userId)).for("no key update");

const isFull = async (tx: Tx, userId: string) =>
  (await tx.select({ n: count() }).from(skills).where(eq(skills.userId, userId)))[0]!.n >= MOST;

/** The person writes one, or changes the one with this name or this id. */
export const saveSkill = (db: Db, userId: string, { name, description, text }: Skill, instead?: string) =>
  db.transaction(async (tx) => {
    await lock(tx, userId);
    if (instead) await tx.delete(skills).where(mine(userId, instead));
    await tx.delete(skills).where(and(active(userId), eq(skills.name, name)));
    if (await isFull(tx, userId)) throw new Expected("skillsFull");
    await tx.insert(skills).values({ userId, name, description, text, state: "active" });
  });

/** From now on the assistant may use it. One with the same name goes. */
export const acceptSkill = (db: Db, userId: string, id: string) =>
  db.transaction(async (tx) => {
    await lock(tx, userId);
    const [row] = await tx.select().from(skills).where(mine(userId, id));
    if (!row) return;
    await tx.delete(skills).where(and(active(userId), eq(skills.name, row.name), ne(skills.id, id)));
    await tx.update(skills).set({ state: "active" }).where(mine(userId, id));
  });

export const deleteSkill = (db: Db, userId: string, id: string) => db.delete(skills).where(mine(userId, id));

/** What the assistant writes. It only ever becomes a draft. */
export const draftSkill = (db: Db, by: { userId: string; threadId: string; call: string }, skill: Skill) =>
  db.transaction(async (tx) => {
    await lock(tx, by.userId);
    const [before] = await tx
      .select({ id: skills.id })
      .from(skills)
      .where(and(eq(skills.userId, by.userId), eq(skills.call, by.call)));
    if (before) return;
    if (await isFull(tx, by.userId)) throw new Refused("There are too many skills. The person has to delete one.");
    const [thread] = await tx.select().from(threads).where(eq(threads.id, by.threadId));
    const { name, description, text } = skill;
    await tx.insert(skills).values({ ...by, name, description, text, state: "draft", strangers: thread!.strangers });
  });

/** What it can do, without the texts. */
export const offered = (db: Db, userId: string) =>
  db
    .select({ id: skills.id, name: skills.name, when: skills.description })
    .from(skills)
    .where(active(userId))
    .orderBy(desc(skills.createdAt), skills.id);

/** So much of the list goes into a conversation by itself, the newest first. `use_skill` gives all of it. */
const ROOM = 10_000;

/** The skills that a conversation has not heard of yet. See runs/begin.server.ts. */
export async function offer(tx: Tx, userId: string, heard: string) {
  let room = ROOM;
  const fresh = (await offered(tx, userId))
    .filter(({ when }) => (room -= when.length + 100) >= 0)
    .filter(({ id }) => !heard.includes(id));
  return fresh.length ? { tool: "use_skill", result: JSON.stringify({ skills: fresh }) } : undefined;
}

export async function readActive(db: Db, userId: string, name: string) {
  const [row] = await db
    .select({ text: skills.text })
    .from(skills)
    .where(and(active(userId), eq(skills.name, name)));
  return row?.text;
}
