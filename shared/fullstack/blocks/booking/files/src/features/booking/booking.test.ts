import { afterAll, beforeAll, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import * as work from "../../server/jobs.ts";
import * as mails from "../../server/mail.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { hold } from "../holds/store.server.ts";
import { claims } from "../holds/tables.server.ts";
import { runJobs } from "../jobs/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";
import { limits } from "../limits/tables.server.ts";
import { staff } from "../staff/tables.server.ts";
import { answerBooking, answerGuest } from "./answer.server.ts";
import { TRAP } from "./booking.ts";
import { keptIn, type Offer, offers } from "./offers.ts";
import { asGuest, changeAsGuest, decide, expire, keyOf, MOST, MOVES, plan } from "./store.server.ts";
import { bookings, closings } from "./tables.server.ts";
import { freeTimes } from "./times.server.ts";

let db: Db;
const offer: Offer = offers.call;
const before = { ...offer };
const send = spyOn(mails, "sendMail").mockImplementation(() => Promise.resolve());
const quiet = spyOn(console, "error").mockImplementation(() => {});
beforeAll(async () => {
  db = await openPglite("memory");
  await db
    .insert(user)
    .values(["ada", "eve"].map((id) => ({ id, name: id, email: `${id}@example.com`, twoFactorEnabled: true })));
  await db.insert(staff).values({ id: "ada" });
});
beforeEach(async () => {
  for (const table of [bookings, closings, claims, jobs, limits]) await db.delete(table);
  delete offer.asks;
  delete offer.step;
  Object.assign(offer, before, { to: "owner@example.com" });
  send.mockClear();
});
afterAll(() => {
  delete offer.to;
  delete offer.step;
  delete offer.asks;
  send.mockRestore();
  quiet.mockRestore();
});

const ben = { name: "Ben", email: "ben@example.com", note: "A new roof" };
const wake = mock(() => {});
let visitors = 0;
/** A browser that sends the form. Each call is another visitor, unless `ip` says who it is. */
function post(starts: Date, more: Record<string, string> = {}, { ip = `10.0.0.${++visitors}`, json = true } = {}) {
  const request = new Request("https://site.example/api/book/call", {
    method: "POST",
    headers: { "x-forwarded-for": ip, accept: json ? "application/json" : "text/html" },
    body: new URLSearchParams({ ...ben, starts: starts.toISOString(), ...more }),
  });
  return answerBooking(request, "call", { db, wake });
}
const only = async () => (await db.select().from(bookings))[0]!;
/** The mails to one address, as they went out. */
const mailsTo = (to: string) => send.mock.calls.map(([mail]) => mail).filter((mail) => mail.to === to);
const reminders = () => mailsTo("ben@example.com").filter((mail) => mail.subject.startsWith("Reminder"));
const placeOf = async (answer: Promise<Response>) => (await answer).headers.get("location");
const everything = async () => {
  await db.update(jobs).set({ runAt: sql`now()` });
  await runJobs(db, work);
};

test("a booked time is gone, and both people get a mail with an entry for their calendar", async () => {
  const [first] = await freeTimes(db, offer);
  expect(await (await post(first!)).json()).toEqual({ problem: null, state: "booked" });
  expect(wake).toHaveBeenCalled();
  expect(await freeTimes(db, offer)).not.toContainEqual(first!);
  await runJobs(db, work);
  const [guest] = mailsTo("ben@example.com");
  const [owner] = mailsTo("owner@example.com");
  const { id } = await only();
  expect(guest).toMatchObject({ replyTo: "owner@example.com", calendar: { method: "REQUEST" } });
  expect(guest!.text).toContain(`/booking/${keyOf(id)}`);
  // Gmail puts a "No" under the entry. It never gets here, so the time would stay taken.
  expect(guest!.text).toContain('"No" in your calendar');
  expect(owner).toMatchObject({ replyTo: "ben@example.com", calendar: { method: "REQUEST" } });
  expect(owner!.text).toContain("A new roof");
  // Anybody can type the address of a stranger, so it says nothing that somebody typed.
  expect(JSON.stringify(guest)).not.toMatch(/Ben\b|roof/);
});

test("two people want the same time: one gets it, the other hears so and sees what is left", async () => {
  const [first] = await freeTimes(db, offer);
  const answers = await Promise.all([post(first!), post(first!, { email: "eve@example.com" })]);
  expect(answers.map((one) => one.status).toSorted((a, b) => a - b)).toEqual([200, 409]);
  const said = (await answers.find((one) => one.status === 409)!.json()) as { problem: string; times: string[] };
  expect(said.problem).toBe("taken");
  expect(said.times.length).toBeGreaterThan(10);
  expect(said.times).not.toContain(first!.toISOString());
  expect(await db.$count(bookings)).toBe(1);
});

test("a time that we don't offer is refused, whatever a request says", async () => {
  const [first] = await freeTimes(db, offer);
  for (const minutes of [1, 60 * 24 * 365, -60 * 24 * 30])
    expect((await post(new Date(first!.getTime() + minutes * 60_000))).status).toBe(409);
  expect((await post(first!, { starts: "tomorrow", email: "ben" })).status).toBe(422);
  expect((await answerBooking(new Request("https://site.example"), "toString", { db, wake })).status).toBe(404);
  expect(await db.$count(bookings)).toBe(0);
  expect(await db.$count(jobs)).toBe(0);
});

test("a second try after a lost answer is the same booking", async () => {
  const [first] = await freeTimes(db, offer);
  const id = crypto.randomUUID();
  for (let i = 0; i < 2; i++) expect((await post(first!, { id })).status).toBe(200);
  await runJobs(db, work);
  expect(send).toHaveBeenCalledTimes(2);
});

test("the same id with another time in it isn't called booked", async () => {
  const [first, second] = await freeTimes(db, offer);
  const id = crypto.randomUUID();
  await post(first!, { id });
  const other = await post(second!, { id });
  expect([other.status, await other.json()]).toEqual([409, { problem: "sentBefore" }]);
  expect(await freeTimes(db, offer)).toContainEqual(second!);
  // Moved since then, and the first request arrives once more.
  await changeAsGuest(db, keyOf(id), { act: "move", starts: second! });
  expect(await (await post(first!, { id })).json()).toEqual({ problem: null, state: "booked" });
  await changeAsGuest(db, keyOf(id), { act: "cancel" });
  expect(await (await post(first!, { id })).json()).toEqual({ problem: "sentBefore" });
  expect(await db.$count(bookings)).toBe(1);
});

test("one visitor, or one address, can't fill the calendar", async () => {
  const times = await freeTimes(db, offer);
  const free = times.filter((_, i) => i % 3 === 0);
  const same = [];
  for (let i = 0; i < 4; i++)
    same.push((await post(free[i]!, { email: i % 2 ? "BEN@example.com" : ben.email })).status);
  expect(same).toEqual([200, 200, 200, 409]);
  const one = [];
  for (let i = 0; i < 6; i++)
    one.push((await post(free[i + 4]!, { email: `${i}@example.com` }, { ip: "10.9.9.9" })).status);
  expect(one).toEqual([200, 200, 200, 200, 200, 429]);
});

test("a filled trap or a flood waits for your yes", async () => {
  const [first, , , later] = await freeTimes(db, offer);
  expect(await (await post(first!, { [TRAP]: "x" })).json()).toMatchObject({ state: "asked" });
  await db.update(limits).set({ count: MOST }).where(eq(limits.key, "booking:call"));
  expect(await (await post(later!)).json()).toMatchObject({ state: "asked" });
});

test("what looks like spam keeps few times, and not for long", async () => {
  const times = (await freeTimes(db, offer)).filter((_, i) => i % 3 === 0);
  const said = [];
  for (let i = 0; i < 6; i++) {
    const answer = await post(times[i + 6]!, { [TRAP]: "x", email: `${i}@example.com` });
    said.push(answer.status);
  }
  expect(said).toEqual([200, 200, 200, 200, 200, 409]);
  expect((await only()).until!.getTime() - Date.now()).toBeLessThan(12 * 3_600_000 + 1);
  expect((await post(times[12]!)).status).toBe(200);
});

test("moving doesn't keep a doubtful time longer, and it ends after a few in a day", async () => {
  const times = (await freeTimes(db, offer)).filter((_, i) => i % 3 === 0);
  await post(times[6]!, { [TRAP]: "x" });
  const { id, until } = await only();
  const move = (i: number) => changeAsGuest(db, keyOf(id), { act: "move", starts: times[i]! });
  for (let i = 0; i < MOVES; i++) await move(7 + i);
  expect((await only()).until).toEqual(until);
  await expect(move(20)).rejects.toThrow("tooMany");
  expect(await only()).toMatchObject({ starts: times[6 + MOVES]!, state: "asked" });
  // Its time has run out, and the job that says so is late.
  await db.delete(limits);
  await db.update(bookings).set({ until: new Date(Date.now() - 1000) });
  await expect(move(20)).rejects.toThrow("over");
});

test("without a script the visitor comes back to their page", async () => {
  const [first] = await freeTimes(db, offer);
  expect(await placeOf(post(first!, {}, { json: false }))).toBe("/book/call#booked");
  expect(await placeOf(post(first!, {}, { json: false }))).toBe("/book/call#unsent");
});

test("a guest moves: the old time is free, the calendar gets the new one, and no old mail goes out", async () => {
  offer.step = 15;
  const [first, second, , , , far] = await freeTimes(db, offer);
  await post(first!);
  const { id } = await only();
  await changeAsGuest(db, keyOf(id), { act: "move", starts: far! });
  expect(await freeTimes(db, offer)).toContainEqual(first!);
  await changeAsGuest(db, keyOf(id), { act: "move", starts: first! });
  // A quarter of an hour later: their own old time is not in the way.
  await changeAsGuest(db, keyOf(id), { act: "move", starts: second! });
  expect(await only()).toMatchObject({ starts: second!, version: 3, state: "booked" });
  await runJobs(db, work);
  const [mail, more] = mailsTo("ben@example.com");
  expect(more).toBeUndefined();
  expect(mail!.calendar!.file).toContain("SEQUENCE:3");
  expect(mail!.subject).toStartWith("New time");
  expect((await post(far!, { email: "eve@example.com" })).status).toBe(200);
  const taken = changeAsGuest(db, keyOf(id), { act: "move", starts: far! });
  await expect(taken).rejects.toThrow("taken");
  expect(await freeTimes(db, offer)).not.toContainEqual(second!);
});

test("a guest cancels: the time is free and both calendars lose the entry", async () => {
  const [first] = await freeTimes(db, offer);
  await post(first!);
  await runJobs(db, work);
  send.mockClear();
  const { id } = await only();
  await changeAsGuest(db, keyOf(id), { act: "cancel" });
  expect(await freeTimes(db, offer)).toContainEqual(first!);
  await everything();
  expect(send).toHaveBeenCalledTimes(2);
  for (const [mail] of send.mock.calls) {
    expect(mail.calendar!.method).toBe("CANCEL");
    expect(mail.calendar!.file).toContain("STATUS:CANCELLED");
    // A file that is only opened looks the same with and without that mark.
    expect(mail.calendar!.file).toMatch(/^SUMMARY:Cancelled: /m);
  }
  await expect(changeAsGuest(db, keyOf(id), { act: "cancel" })).rejects.toThrow("over");
  expect(await asGuest(db, keyOf(id))).toMatchObject({ state: "cancelled", isOpen: false, times: [] });
});

test("only the whole link opens a booking, and only a button changes it", async () => {
  const [first] = await freeTimes(db, offer);
  await post(first!);
  const { id } = await only();
  const other = keyOf(crypto.randomUUID()).slice(36);
  for (const key of [id, id + other, "", `${keyOf(id)}x`]) {
    expect(await asGuest(db, key)).toBeNull();
    await expect(changeAsGuest(db, key, { act: "cancel" })).rejects.toThrow("over");
  }
  const say = async (body: Record<string, string>) => {
    const request = new Request("https://site.example/api/booking/x", {
      method: "POST",
      body: new URLSearchParams(body),
    });
    return (await answerGuest(request, keyOf(id), { db, wake })).headers.get("location");
  };
  expect(await say({ act: "destroy" })).toBe(`/booking/${keyOf(id)}#failed`);
  expect(await say({ act: "move", starts: new Date().toISOString() })).toBe(`/booking/${keyOf(id)}#taken`);
  expect(await say({ act: "cancel" })).toBe(`/booking/${keyOf(id)}`);
  expect(await say({ act: "cancel" })).toBe(`/booking/${keyOf(id)}#over`);
});

test("you say yes, and only then it is in a calendar", async () => {
  offer.asks = true;
  const [first, second] = await freeTimes(db, offer);
  expect(await (await post(first!)).json()).toMatchObject({ state: "asked" });
  expect(await freeTimes(db, offer)).not.toContainEqual(first!);
  await runJobs(db, work);
  expect(mailsTo("owner@example.com")[0]!.subject).toStartWith("Yes or no?");
  expect(send.mock.calls.every(([mail]) => !mail.calendar)).toBe(true);
  const { id } = await only();
  await decide(db, "ada", { act: "accept", id, version: 0 });
  await expect(decide(db, "ada", { act: "accept", id, version: 1 })).rejects.toThrow("over");
  expect((await db.select().from(claims)).map(({ until }) => until)).toEqual([null]);
  send.mockClear();
  await runJobs(db, work);
  expect(mailsTo("ben@example.com")).toMatchObject([{ calendar: { method: "REQUEST" } }]);
  // Another time is another question.
  await changeAsGuest(db, keyOf(id), { act: "move", starts: second! });
  expect(await only()).toMatchObject({ state: "asked" });
  send.mockClear();
  await runJobs(db, work);
  expect(mailsTo("ben@example.com")).toMatchObject([{ calendar: { method: "CANCEL" } }]);
});

test("staff decide about the time that they saw, and not about another one", async () => {
  offer.asks = true;
  const [first, second] = await freeTimes(db, offer);
  await post(first!);
  const { id } = await only();
  await changeAsGuest(db, keyOf(id), { act: "move", starts: second! });
  for (const act of ["accept", "cancel"] as const)
    await expect(decide(db, "ada", { act, id, version: 0 })).rejects.toThrow("changed");
  expect(await only()).toMatchObject({ state: "asked", starts: second! });
  await decide(db, "ada", { act: "accept", id, version: 1 });
  expect(await only()).toMatchObject({ state: "booked", starts: second! });
});

test("a question ends at its deadline although no job runs", async () => {
  offer.asks = true;
  const [first] = await freeTimes(db, offer);
  await post(first!);
  const { id } = await only();
  const past = sql`now() - interval '1 second'`;
  await db.update(bookings).set({ until: past });
  await db.update(claims).set({ until: past });
  expect(await freeTimes(db, offer)).toContainEqual(first!);
  await expect(decide(db, "ada", { act: "accept", id, version: 0 })).rejects.toThrow("over");
  // Somebody else gets it, and the late job takes nothing away from them.
  expect((await post(first!, { email: "eve@example.com" })).status).toBe(200);
  await expire(db, id, 0);
  expect(await freeTimes(db, offer)).not.toContainEqual(first!);
});

test("without an answer the time is free again, and the guest hears it", async () => {
  offer.asks = true;
  const [first] = await freeTimes(db, offer);
  await post(first!);
  const { id, version } = await only();
  await expire(db, id, version + 1);
  expect(await only()).toMatchObject({ state: "asked" });
  // Everything that was planned: the question, the same one again after half of the time, and the end.
  await everything();
  expect(mailsTo("owner@example.com").filter((mail) => mail.subject.startsWith("Yes or no?"))).toHaveLength(2);
  expect(await only()).toMatchObject({ state: "cancelled" });
  await everything();
  expect(mailsTo("ben@example.com").at(-1)!.subject).toStartWith("Cancelled");
  expect(await freeTimes(db, offer)).toContainEqual(first!);
});

test("a reminder comes a day before, and not for a booking that has moved or was cancelled", async () => {
  const far = (await freeTimes(db, offer)).filter((time) => time.getTime() > Date.now() + 72 * 3_600_000);
  await post(far[0]!);
  const { id } = await only();
  const due = db.select().from(jobs).where(eq(jobs.kind, "bookingReminder"));
  const [reminder] = await due;
  expect(far[0]!.getTime() - reminder!.runAt!.getTime()).toBe(24 * 3_600_000);
  await changeAsGuest(db, keyOf(id), { act: "move", starts: far[5]! });
  await everything();
  expect(reminders()).toHaveLength(1);
  expect(reminders()[0]!.text).toContain(keyOf(id));
});

test("staff close a week, and nobody else can do anything", async () => {
  const zoned = (time: Date) => time.toLocaleString("sv", { timeZone: offer.zone }).slice(0, 16).replace(" ", "T");
  const times = await freeTimes(db, offer);
  const closing = { act: "close", key: "person:me", starts: zoned(times[0]!), ends: zoned(times[5]!) } as const;
  for (const to of [closing, { act: "cancel", id: crypto.randomUUID(), version: 0 } as const])
    await expect(decide(db, "eve", to)).rejects.toThrow("failed");
  expect(await plan(db, "eve")).toMatchObject({ ahead: [], closed: [] });

  await post(times[1]!);
  await expect(decide(db, "ada", closing)).rejects.toThrow("taken");
  const { id } = await only();
  await expect(decide(db, "ada", { act: "open", id })).rejects.toThrow("changed");
  await decide(db, "ada", { act: "cancel", id, version: 0 });
  await decide(db, "ada", closing);
  expect((await freeTimes(db, offer))[0]).toEqual(times[5]);
  await expect(decide(db, "ada", { ...closing, ends: closing.starts })).rejects.toThrow("order");
  const { ahead, closed } = await plan(db, "ada");
  expect(ahead).toEqual([]);
  expect(closed).toMatchObject([{ key: "person:me", starts: times[0], ends: times[5] }]);
  await decide(db, "ada", { act: "open", id: closed[0]!.id });
  expect((await freeTimes(db, offer))[0]).toEqual(times[0]);
});

test("a loan of the same thing is no closing, and staff can't open it", async () => {
  const [first] = await freeTimes(db, offer);
  const loan = crypto.randomUUID();
  await hold(db, loan, offer.needs, { starts: first!, ends: new Date(first!.getTime() + 3_600_000) });
  expect((await plan(db, "ada")).closed).toEqual([]);
  await expect(decide(db, "ada", { act: "open", id: loan })).rejects.toThrow("changed");
  expect(await db.$count(claims)).toBe(1);
});

const drill = (units: number): Offer => ({ ...offer, needs: [{ key: "tool:drill", units }] });
test("two offers that disagree on how many there are stop the start", () => {
  expect(keptIn([drill(3), drill(3)]).get("tool:drill")).toMatchObject({ units: 3 });
  expect(() => keptIn([drill(3), drill(2)])).toThrow("tool:drill");
});
