import { and, asc, count, desc, eq, getTableColumns, lte } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { Refused } from "../../server/outside.server.ts";
import type { Locale } from "../../words/locales.ts";
import { mayAct } from "../account/acting.server.ts";
import { user } from "../account/tables.server.ts";
import { instructions } from "../chat/instructions.ts";
import type { Status } from "../chat/part.ts";
import { ask } from "../chat/store.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { schedules } from "./tables.server.ts";
import { nextTime, type Plan } from "./when.ts";

const MOST = 50;
/** After so many in a row it pauses itself. Something is wrong then, and every try costs money. */
const FAILURES = 3;

export type Schedule = typeof schedules.$inferSelect;
const mine = (userId: string, id: string) => and(eq(schedules.userId, userId), eq(schedules.id, id));

export async function listSchedules(db: Db, userId: string) {
  const { userId: _, call, model, locale, failures, ...shown } = getTableColumns(schedules);
  return db
    .select({ ...shown, threadId: runs.threadId, status: runs.status })
    .from(schedules)
    .leftJoin(runs, eq(runs.id, schedules.runId))
    .where(eq(schedules.userId, userId))
    .orderBy(desc(schedules.createdAt), schedules.id);
}

/** One change at a time for each person, so two of them can't both find the last free place. */
async function isFull(tx: Tx, userId: string) {
  await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("no key update");
  const [row] = await tx.select({ n: count() }).from(schedules).where(eq(schedules.userId, userId));
  return row!.n >= MOST;
}

export type Wish = Pick<Schedule, "title" | "question" | "mail"> & Plan & { locale: Locale };

const begun = (wish: Wish) => {
  const next = nextTime(wish);
  if (!next) throw new Expected("schedulePast");
  return { ...wish, next, state: "on" as const, failures: 0 };
};

/** The person makes one, changes one, or switches a proposal on. From then on it runs. */
export const saveSchedule = (db: Db, userId: string, wish: Wish, model: string, id?: string) =>
  db.transaction(async (tx) => {
    const values = begun(wish);
    if (id) await tx.update(schedules).set(values).where(mine(userId, id));
    else if (await isFull(tx, userId)) throw new Expected("schedulesFull");
    else await tx.insert(schedules).values({ ...values, userId, model });
  });

export const pause = (db: Db, userId: string, id: string) =>
  db
    .update(schedules)
    .set({ state: "paused", next: null })
    .where(and(mine(userId, id), eq(schedules.state, "on")));

export const resume = (db: Db, userId: string, id: string) =>
  db.transaction(async (tx) => {
    const [row] = await tx.select().from(schedules).where(mine(userId, id));
    if (row && row.state !== "draft") await tx.update(schedules).set(begun(row)).where(mine(userId, id));
  });

export const deleteSchedule = (db: Db, userId: string, id: string) => db.delete(schedules).where(mine(userId, id));

interface Proposal extends Omit<Wish, "zone" | "locale"> {
  userId: string;
  threadId: string;
  call: string;
}

/** What the assistant proposes. Nothing happens before the person switches it on. */
export const propose = (db: Db, { userId, threadId, call, title, question, mail, start, time, repeat }: Proposal) =>
  db.transaction(async (tx) => {
    const same = and(eq(schedules.userId, userId), eq(schedules.call, call));
    if ((await tx.select({ id: schedules.id }).from(schedules).where(same)).length) return;
    if (await isFull(tx, userId)) throw new Refused("There are too many schedules. The person has to delete one.");
    const [thread] = await tx.select().from(threads).where(eq(threads.id, threadId));
    const { model, strangers } = thread!;
    const plan = { start, time, repeat, zone: "UTC", locale: "en" as const };
    const wish = { userId, call, title, question, mail, ...plan };
    await tx.insert(schedules).values({ ...wish, model, strangers, state: "draft" });
  });

const over = (status: Status) => !["working", "waiting", "away"].includes(status);
const failed = (status: Status) => over(status) && status !== "done" && status !== "stopped";

/** Starts what is due. Answers with those that paused themselves. */
export async function startDue(db: Db, now = new Date()) {
  const paused: Schedule[] = [];
  for (let n = 0; n < 50; n++) {
    const { found, failing } = await db.transaction((tx) => startOne(tx, now));
    if (!found) break;
    if (failing) paused.push(found);
  }
  return paused;
}

/** Several servers may do this at the same time: the schedule is locked while its conversation is made, and both are
 * saved together. So each time happens once, also when a server dies in the middle. */
async function startOne(tx: Tx, now: Date): Promise<{ found?: Schedule; failing?: true }> {
  const [found] = await tx
    .select()
    .from(schedules)
    .where(lte(schedules.next, now))
    .orderBy(asc(schedules.next))
    .limit(1)
    .for("update", { skipLocked: true });
  if (!found) return {};
  const { id, userId, title, question, model, zone, runId } = found;
  const set = (values: Partial<Schedule>) => tx.update(schedules).set(values).where(eq(schedules.id, id));
  const next = nextTime(found, now);
  if (!(await mayAct(tx, userId))) {
    await set({ next, state: next ? "on" : "over" });
    return { found };
  }
  const [last] = runId ? await tx.select().from(runs).where(eq(runs.id, runId)) : [];
  if (last && !over(last.status)) {
    // It still works, or waits for the person. A second one beside it would only ask the same.
    await set({ next });
    return { found };
  }
  const failures = last && failed(last.status) ? found.failures + 1 : 0;
  if (failures >= FAILURES) {
    await set({ state: "failing", next: null });
    return { found, failing: true };
  }
  const made = { id: crypto.randomUUID(), threadId: crypto.randomUUID() };
  await ask(tx, userId, { ...made, text: question, model, instructions, zone });
  await tx.update(threads).set({ title }).where(eq(threads.id, made.threadId));
  await set({ next, runId: made.id, failures, state: next ? "on" : "over" });
  return { found };
}
