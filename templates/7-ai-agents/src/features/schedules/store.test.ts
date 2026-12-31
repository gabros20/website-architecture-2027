import { afterEach, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import * as acting from "../account/acting.server.ts";
import { user } from "../account/tables.server.ts";
import type { Status } from "../chat/part.ts";
import { ask, readTurns } from "../chat/store.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { tellOwner, tellPaused } from "./news.server.ts";
import * as store from "./store.server.ts";
import { schedules } from "./tables.server.ts";

let db: Db;
let mails: string[] = [];
const log = spyOn(console, "info").mockImplementation((text: string) => void mails.push(text));
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  mails = [];
  await db.delete(user);
  for (const id of ["ada", "bob"]) await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
});
afterEach(() => log.mockClear());

const DAY = 86_400_000;
const later = (days: number) => new Date(Date.now() + days * DAY);
const dayOf = (at: Date) => at.toISOString().slice(0, 10);
const wish = (repeat: store.Wish["repeat"] = "day") => ({
  title: "Ink",
  question: "How much ink is left?",
  start: dayOf(later(1)),
  time: "08:00",
  repeat,
  zone: "UTC",
  mail: true,
  locale: "en" as const,
});
const only = async () => (await db.select().from(schedules))[0]!;
const save = async (repeat?: store.Wish["repeat"]) => {
  await store.saveSchedule(db, "ada", wish(repeat), "m");
  return only();
};
const end = async (status: Status) => {
  const { runId } = await only();
  await db.update(runs).set({ status }).where(eq(runs.id, runId!));
  return runId!;
};

test("asks its question in a new conversation each time", async () => {
  const { next } = await save();
  expect(next!.toISOString()).toBe(`${dayOf(later(1))}T08:00:00.000Z`);
  await store.startDue(db, new Date(next!.getTime() - 1));
  expect(await db.select().from(runs)).toEqual([]);

  await store.startDue(db, next!);
  await store.startDue(db, next!);
  const [thread, ...more] = await db.select().from(threads);
  expect(more).toEqual([]);
  expect(thread).toMatchObject({ userId: "ada", title: "Ink", model: "m" });
  const turns = (await readTurns(db, "ada", thread!.id))!.turns;
  expect(turns).toMatchObject([{ question: "How much ink is left?", status: "working" }]);
  await end("done");
  await store.startDue(db, later(3));
  expect(await db.select().from(threads)).toHaveLength(2);
});

test("asks nothing for somebody who may not act, and goes on when they may again", async () => {
  await save();
  const may = spyOn(acting, "mayAct").mockResolvedValue(false);
  await store.startDue(db, later(3));
  may.mockRestore();
  expect(await db.select().from(runs)).toEqual([]);
  expect(await only()).toMatchObject({ state: "on", failures: 0 });
  await store.startDue(db, later(5));
  expect(await db.select().from(runs)).toHaveLength(1);
});

test("days that were missed don't come back all at once", async () => {
  await save();
  await store.startDue(db, later(30));
  expect(await db.select().from(threads)).toHaveLength(1);
  expect((await only()).next!.getTime()).toBeGreaterThan(later(30).getTime());
});

test("what happens once is over afterwards", async () => {
  await save("once");
  await store.startDue(db, later(3));
  expect(await only()).toMatchObject({ state: "over", next: null });
  const past = { ...wish("once"), start: dayOf(later(-3)) };
  await expect(store.saveSchedule(db, "ada", past, "m")).rejects.toThrow("schedulePast");
});

test("doesn't ask again while the last answer waits for the person", async () => {
  await save();
  await store.startDue(db, later(3));
  await end("waiting");
  await store.startDue(db, later(6));
  expect(await db.select().from(threads)).toHaveLength(1);
  expect((await only()).next!.getTime()).toBeGreaterThan(later(6).getTime());
});

test("pauses itself after three failures in a row, and says so", async () => {
  await save();
  const days = [3, 6, 9, 12, 15];
  for (const [i, status] of (["modelDown", "done", "limit", "modelDown", "interrupted"] as const).entries()) {
    expect(await store.startDue(db, later(days[i]!))).toEqual([]);
    await end(status);
  }
  const paused = await store.startDue(db, later(18));
  expect(paused).toHaveLength(1);
  expect(await only()).toMatchObject({ state: "failing", next: null });
  expect(await db.select().from(threads)).toHaveLength(5);
  await tellPaused(db, paused[0]!);
  await tellPaused(db, { ...paused[0]!, mail: false });
  expect(mails).toHaveLength(1);
  expect(mails[0]).toContain("Paused: Ink");

  await store.resume(db, "bob", (await only()).id);
  expect((await only()).state).toBe("failing");
  await store.resume(db, "ada", (await only()).id);
  expect(await only()).toMatchObject({ state: "on", failures: 0 });
});

test("a proposal of the assistant does nothing until the person switches it on", async () => {
  const threadId = crypto.randomUUID();
  await ask(db, "ada", { id: crypto.randomUUID(), threadId, text: "Every day", model: "x", instructions: "" });
  await db.update(threads).set({ strangers: true });
  const { zone: _, locale, ...plan } = wish();
  const proposal = { ...plan, userId: "ada", threadId, call: "1" };
  await store.propose(db, proposal);
  await store.propose(db, proposal);
  expect(await store.listSchedules(db, "ada")).toMatchObject([{ state: "draft", next: null, strangers: true }]);
  const { id } = await only();
  await store.resume(db, "ada", id);
  await store.startDue(db, later(30));
  expect(await db.select().from(threads)).toHaveLength(1);

  await store.saveSchedule(db, "bob", wish(), "m", id);
  expect((await only()).state).toBe("draft");
  await store.saveSchedule(db, "ada", { ...wish(), zone: "Europe/Budapest" }, "m", id);
  expect(await only()).toMatchObject({ state: "on", zone: "Europe/Budapest", model: "x" });
});

test("nobody touches the schedules of somebody else", async () => {
  const { id } = await save();
  await store.pause(db, "bob", id);
  await store.deleteSchedule(db, "bob", id);
  expect((await only()).state).toBe("on");
  expect(await store.listSchedules(db, "bob")).toEqual([]);
  await store.pause(db, "ada", id);
  await store.startDue(db, later(30));
  expect(await db.select().from(threads)).toEqual([]);
  await store.deleteSchedule(db, "ada", id);
  expect(await store.listSchedules(db, "ada")).toEqual([]);
});

test("mails how it went, without the answer", async () => {
  await save();
  await store.startDue(db, later(3));
  const { runId } = await only();
  await tellOwner(db, runId!, "working");
  await tellOwner(db, crypto.randomUUID(), "done");
  expect(mails).toEqual([]);
  await tellOwner(db, runId!, "waiting");
  await tellOwner(db, runId!, "limit");
  expect(mails[0]).toContain("ada@example.com");
  expect(mails[0]).toContain("Your decision: Ink");
  expect(mails[0]).toMatch(/\/chat\/[0-9a-f-]{36}/);
  expect(mails[1]).toContain("It didn't work: Ink");
  await db.update(schedules).set({ mail: false });
  await tellOwner(db, runId!, "done");
  expect(mails).toHaveLength(2);
});

// hungarian:start
test("a mail speaks the language in which the person planned", async () => {
  await store.saveSchedule(db, "ada", { ...wish(), locale: "hu" }, "m");
  await store.startDue(db, later(3));
  await tellOwner(db, (await only()).runId!, "waiting");
  expect(mails[0]).toContain("A döntésedre vár: Ink");
  expect(mails[0]).toMatch(/\/hu\/chat\/[0-9a-f-]{36}/);
});
// hungarian:end
