// These run on a real Postgres in memory, with the real migrations.
import { afterAll, beforeAll, expect, setSystemTime, test } from "bun:test";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import { authOptions } from "../../server/auth-options.server.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../../server/schema.ts";
import { MOST_AT_ONCE } from "./reservation.ts";
import { cancel, letGo, reservationsOf, reserve, takenDays } from "./store.server.ts";

let db: Db;
beforeAll(async () => {
  // The dates below stay ahead of us, whatever the year.
  setSystemTime(new Date("2027-01-15T12:00:00Z"));
  db = await openPglite("memory");
  await db.insert(user).values(["ada", "bo", "cy"].map((id) => ({ id, name: id, email: `${id}@example.com` })));
});

afterAll(() => {
  setSystemTime();
});

/** What the visitor is told: null when it worked. */
const told = (booking: Promise<unknown>) =>
  booking.then(
    () => null,
    (error: unknown) => (error instanceof Expected ? error.code : error),
  );

test("only one of ten people who click at the same time gets the tool", async () => {
  const tries = Array.from({ length: 10 }, (_, i) =>
    told(reserve(db, i % 2 ? "ada" : "bo", { toolId: "cylinder-press", from: "2027-03-01", days: 2 })),
  );
  const answers = await Promise.all(tries);
  expect(answers.filter((answer) => answer === null)).toHaveLength(1);
  expect(answers.filter((answer) => answer === "daysTaken")).toHaveLength(9);
});

test("a loan that overlaps by one day is refused and leaves nothing behind", async () => {
  await reserve(db, "ada", { toolId: "guillotine", from: "2027-03-10", days: 3 });
  const bookedBefore = (await reservationsOf(db, "bo", "2027-03-08")).length;
  expect(await told(reserve(db, "bo", { toolId: "guillotine", from: "2027-03-08", days: 3 }))).toBe("daysTaken");
  expect(await takenDays(db, "guillotine", "2027-03-01")).toEqual(["2027-03-10", "2027-03-11", "2027-03-12"]);
  expect(await reservationsOf(db, "bo", "2027-03-08")).toHaveLength(bookedBefore);
  expect(await told(reserve(db, "bo", { toolId: "guillotine", from: "2027-03-13", days: 1 }))).toBeNull();
});

test("only a taken day is called taken: any other problem stays an error", async () => {
  const wanted = { toolId: "no-such-machine", from: "2027-03-20", days: 1 };
  expect(await told(reserve(db, "ada", wanted))).toBeInstanceOf(Error);
});

test("nobody can cancel for somebody else, and a cancelled day is free again", async () => {
  const wanted = { toolId: "book-press", from: "2027-04-01", days: 1 };
  const made = await reserve(db, "ada", wanted);
  expect(await cancel(db, "bo", made.id)).toBe(false);
  expect(await cancel(db, "ada", made.id)).toBe(true);
  expect(await told(reserve(db, "bo", wanted))).toBeNull();
  expect((await reservationsOf(db, "bo", "2027-04-01")).map((r) => r.tool)).toEqual(["Book press"]);
});

test("a loan stays on the list until its last day is over", async () => {
  await reserve(db, "ada", { toolId: "screen-table", from: "2027-05-10", days: 3 });
  const listed = async (day: string) => (await reservationsOf(db, "ada", day)).some((r) => r.from === "2027-05-10");
  expect(await listed("2027-05-12")).toBe(true);
  expect(await listed("2027-05-13")).toBe(false);
});

test("one person can't book everything, not even with many clicks at once", async () => {
  const tries = Array.from({ length: MOST_AT_ONCE + 5 }, (_, i) =>
    told(reserve(db, "cy", { toolId: "duplicator", from: `2027-06-${String(i + 1).padStart(2, "0")}`, days: 1 })),
  );
  const answers = await Promise.all(tries);
  expect(answers.filter((answer) => answer === null)).toHaveLength(MOST_AT_ONCE);
  expect(answers.filter((answer) => answer === "tooManyBookings")).toHaveLength(5);
  expect(await takenDays(db, "duplicator", "2027-06-01")).toHaveLength(MOST_AT_ONCE);
  // Somebody else still can.
  expect(await told(reserve(db, "bo", { toolId: "duplicator", from: "2027-06-20", days: 1 }))).toBeNull();
});

test("a loan can be cancelled until the day before, and not while the machine is out", async () => {
  const wanted = { toolId: "book-press", from: "2027-01-20", days: 2 };
  const { id } = await reserve(db, "ada", wanted);
  const out = async (day: string) => (await reservationsOf(db, "ada", day)).find((r) => r.id === id)?.out;
  expect([await out("2027-01-19"), await out("2027-01-20")]).toEqual([false, true]);
  setSystemTime(new Date("2027-01-20T08:00:00Z"));
  expect(await told(cancel(db, "ada", id))).toBe("begun");
  expect(await cancel(db, "bo", id)).toBe(false);
  expect(await takenDays(db, "book-press", "2027-01-20")).toContain("2027-01-20");
  setSystemTime(new Date("2027-01-19T08:00:00Z"));
  expect(await cancel(db, "ada", id)).toBe(true);
  setSystemTime(new Date("2027-01-15T12:00:00Z"));
});

/** Somebody with an account of their own, who presses "Delete my account". */
async function leaver(name: string) {
  const { api } = betterAuth({
    ...authOptions(db, { beforeLeaving: (id) => letGo(db, id) }),
    logger: { disabled: true },
  });
  const person = { name, email: `${name}@example.org`, password: "correct horse battery" };
  const { headers, response } = await api.signUpEmail({ body: person, returnHeaders: true });
  const cookie = headers.getSetCookie().map((one) => one.split(";")[0]!);
  const leave = () =>
    api.deleteUser({ body: { password: person.password }, headers: new Headers({ cookie: cookie.join("; ") }) }).then(
      () => null,
      (error: { body?: { code?: string } }) => error.body?.code ?? error,
    );
  return {
    id: response.user.id,
    leave,
    there: async () => (await db.$count(user, eq(user.id, response.user.id))) === 1,
  };
}

test("an account with bookings ahead can go, and their days are free again", async () => {
  const { id, leave, there } = await leaver("dana");
  await reserve(db, id, { toolId: "guillotine", from: "2027-07-01", days: 2 });
  expect(await leave()).toBeNull();
  expect(await there()).toBe(false);
  expect(await takenDays(db, "guillotine", "2027-07-01")).toEqual([]);
});

test("an account stays while its person has a machine, with every booking, and can go the day after", async () => {
  const { id, leave, there } = await leaver("eli");
  await reserve(db, id, { toolId: "guillotine", from: "2027-01-15", days: 3 });
  await reserve(db, id, { toolId: "guillotine", from: "2027-08-01", days: 1 });
  expect(await leave()).toBe("stillOut");
  expect(await there()).toBe(true);
  expect(await reservationsOf(db, id, "2027-01-15")).toHaveLength(2);
  // On the last day too. Days are counted in the studio, where 23:30 UTC is already tomorrow.
  setSystemTime(new Date("2027-01-17T12:00:00Z"));
  expect(await told(letGo(db, id))).toBe("stillOut");
  setSystemTime(new Date("2027-01-17T23:30:00Z"));
  expect(await told(letGo(db, id))).toBeNull();
  setSystemTime(new Date("2027-01-15T12:00:00Z"));
});

test("the database refuses to lose a booking that came in at the last moment", async () => {
  const { id, there } = await leaver("fay");
  await letGo(db, id);
  await reserve(db, id, { toolId: "screen-table", from: "2027-01-15", days: 1 });
  expect(await told(db.delete(user).where(eq(user.id, id)))).toBeInstanceOf(Error);
  expect(await there()).toBe(true);
});
