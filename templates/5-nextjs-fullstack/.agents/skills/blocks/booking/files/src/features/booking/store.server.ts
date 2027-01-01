import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { and, asc, eq, gt, ne, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import type { Locale } from "../../words/locales.ts";
import { hold, letGo } from "../holds/store.server.ts";
import { later } from "../jobs/store.server.ts";
import { allow } from "../limits/store.server.ts";
import { asStaff, isStaff } from "../staff/store.server.ts";
import type { Change, Decide, NewBooking } from "./booking.ts";
import { isOffer, kept, type Offer, type OfferName, offerOf } from "./offers.ts";
import { type Booking, bookings, closings } from "./tables.server.ts";
import { freeTimes, isOffered } from "./times.server.ts";

const HOUR = 3_600_000;
/** More than this in an hour for one offer are not booked at once. They wait for your yes. */
export const MOST = 30;
/** Hours for your answer to what looks like spam. In this time no more than DOUBTS of them keep a time of an offer. */
const DOUBT = 12;
/** So often a guest can move one booking in a day. */
export const MOVES = 5;
const DOUBTS = 5;
const plus = (moment: Date, minutes: number) => new Date(moment.getTime() + minutes * 60_000);

const sign = (id: string) =>
  createHmac("sha256", env().BETTER_AUTH_SECRET).update(`booking:${id}`).digest("base64url").slice(0, 22);
/** The end of the link in the mails to a guest. Whoever has it can move and cancel this booking, and see no other. */
export const keyOf = (id: string) => id + sign(id);
function idOf(key: string) {
  const [id, given, real] = [key.slice(0, 36), Buffer.from(key.slice(36)), Buffer.from(sign(key.slice(0, 36)))];
  return given.length === real.length && timingSafeEqual(given, real) ? id : null;
}

/** Keeps the time for this booking, or throws "taken". With `until` only so long, also when no job runs. */
const keep = (tx: Tx, { needs, minutes, gap = 0 }: Offer, id: string, starts: Date, until: Date | null) =>
  hold(tx, id, needs, { starts, ends: plus(starts, minutes + gap), ...(until && { until }) });

/** The same for a time that a request names. It has to be one that we offer: a request can say anything. */
async function take(tx: Tx, offer: Offer, id: string, starts: Date, until: Date | null) {
  if (!(await isOffered(tx, offer, starts, id))) throw new Expected("taken");
  await keep(tx, offer, id, starts, until);
}

/** Two days for your answer, and never longer than until it begins. */
const answerBy = (starts: Date, hours = 48) => new Date(Math.min(Date.now() + hours * HOUR, starts.getTime()));
const hash = (text: string) => createHash("sha256").update(text).digest("base64url");

/**
 * Plans every mail about a change, in the transaction of the change. Each job names the version it is about. When the
 * booking changes again before it runs, it does nothing.
 */
async function tell(tx: Tx, { id, version, state, starts, until }: Booking, was: Booking["state"] | null) {
  for (const to of ["guest", "owner"] as const) await later(tx, "bookingMail", { id, version, to, was });
  const dayBefore = new Date(starts.getTime() - 24 * HOUR);
  if (state === "booked" && dayBefore.getTime() > Date.now() + HOUR)
    await later(tx, "bookingReminder", { id, version }, { at: dayBefore, days: 0.5 });
  if (state === "asked" && until) {
    const half = new Date((Date.now() + until.getTime()) / 2);
    await later(tx, "bookingMail", { id, version, to: "owner", was }, { at: half });
    await later(tx, "bookingExpires", { id, version }, { at: until });
  }
}

/** Books a time. The answer says whether it is booked, or waits for your yes. */
export const book = (db: Db, name: OfferName, guest: NewBooking, more: { locale: Locale; trap?: string }) =>
  db.transaction(async (tx) => {
    const { id = randomUUID(), starts, ...person } = guest;
    const offer = offerOf(name);
    const isFlood = !(await allow(tx, `booking:${name}`, { most: MOST, seconds: 3600 }));
    const isOdd = !!more.trap || isFlood;
    const state = offer.asks || isOdd ? "asked" : "booked";
    const until = state === "asked" ? answerBy(starts, isOdd ? DOUBT : undefined) : null;
    const sent = hash(JSON.stringify([name, starts, person]));
    const [booking] = await tx
      .insert(bookings)
      .values({
        id,
        offer: name,
        state,
        starts,
        ends: plus(starts, offer.minutes),
        until,
        ...person,
        locale: more.locale,
        sent,
      })
      .onConflictDoNothing()
      .returning();
    if (!booking) {
      // A second click, or a second try after a lost answer. With another time in it, it is neither.
      const [known] = await tx.select().from(bookings).where(eq(bookings.id, id));
      if (known?.sent !== sent || known.state === "cancelled") throw new Expected("sentBefore");
      return known.state;
    }
    // Anybody can type the address of a stranger. They get three mails a day from us at most.
    if (!(await allow(tx, `booking:${hash(person.email.toLowerCase())}`, { most: 3, seconds: 24 * 3600 })))
      throw new Expected("tooMany");
    if (isOdd && !(await allow(tx, `doubt:${name}`, { most: DOUBTS, seconds: DOUBT * 3600 })))
      throw new Expected("tooMany");
    await take(tx, offer, id, starts, until);
    await tell(tx, booking, null);
    return state;
  });

/** Changes a booking that is still ahead of us, one change after the other. `seen` is the version that somebody had in
 * front of them: they don't decide about anything else. */
const change = (db: Db, id: string, work: (tx: Tx, was: Booking) => Promise<Partial<Booking>>, seen?: number) =>
  db.transaction(async (tx) => {
    const [was] = await tx.select().from(bookings).where(eq(bookings.id, id)).for("update");
    if (!was || was.state === "cancelled" || was.starts.getTime() < Date.now()) throw new Expected("over");
    if (seen !== undefined && was.version !== seen) throw new Expected("changed");
    const [now] = await tx
      .update(bookings)
      .set({ until: null, ...(await work(tx, was)), version: was.version + 1 })
      .where(eq(bookings.id, id))
      .returning();
    await tell(tx, now!, was.state);
  });

const cancel = (db: Db, id: string, seen?: number) =>
  change(
    db,
    id,
    async (tx) => {
      await letGo(tx, id);
      return { state: "cancelled" };
    },
    seen,
  );

const accept = (db: Db, id: string, seen: number) =>
  change(
    db,
    id,
    async (tx, { offer, state, starts, until }) => {
      if (state !== "asked" || !until || until.getTime() <= Date.now() || !isOffer(offer)) throw new Expected("over");
      // From now on for good.
      await keep(tx, offerOf(offer), id, starts, null);
      return { state: "booked" };
    },
    seen,
  );

const move = (db: Db, id: string, starts: Date) =>
  change(db, id, async (tx, { offer: name, state, until: open }) => {
    if (!isOffer(name) || (open && open.getTime() <= Date.now())) throw new Expected("over");
    // Each move is a mail to two people.
    if (!(await allow(tx, `move:${id}`, { most: MOVES, seconds: 24 * 3600 }))) throw new Expected("tooMany");
    const offer = offerOf(name);
    // You said yes to another time.
    const now = offer.asks ? "asked" : state;
    // A question that is open keeps its end, or whoever moves it again and again keeps a time for ever.
    const end = open ?? answerBy(starts);
    const until = now === "asked" ? (end < starts ? end : starts) : null;
    await take(tx, offer, id, starts, until);
    return { starts, ends: plus(starts, offer.minutes), state: now, until };
  });

/** What a guest does behind their link. */
export async function changeAsGuest(db: Db, key: string, to: Change) {
  const id = idOf(key);
  if (!id) throw new Expected("over");
  await (to.act === "cancel" ? cancel(db, id) : move(db, id, to.starts));
}

/** What a guest sees behind their link, with the times they can move to. Null when the link is wrong. */
export async function asGuest(db: Db, key: string) {
  const id = idOf(key);
  const [booking] = id ? await db.select().from(bookings).where(eq(bookings.id, id)) : [];
  if (!booking) return null;
  const { offer: name, state, starts, ends } = booking;
  const isOpen = state !== "cancelled" && starts.getTime() > Date.now();
  const offer = isOffer(name) ? offerOf(name) : null;
  const times = isOpen && offer ? await freeTimes(db, offer, { except: booking.id }) : [];
  return { offer: name, state, starts, ends, isOpen, zone: offer?.zone ?? "UTC", times };
}

const zoneOf = (key: string) => kept.get(key)?.zone ?? "UTC";

/** What is ahead, and when nobody can book. Empty for everybody who isn't staff. */
export async function plan(db: Db, staffId: string) {
  const [ahead, closed] = await Promise.all([
    db
      .select()
      .from(bookings)
      .where(and(asStaff(db, staffId), ne(bookings.state, "cancelled"), gt(bookings.ends, sql`now()`)))
      .orderBy(asc(bookings.starts), asc(bookings.id))
      .limit(200),
    db
      .select()
      .from(closings)
      .where(and(asStaff(db, staffId), gt(closings.ends, sql`now()`)))
      .orderBy(asc(closings.starts), asc(closings.id))
      .limit(200),
  ]);
  return {
    keys: [...kept.keys()],
    ahead: ahead.map((one) => ({ ...one, zone: isOffer(one.offer) ? offerOf(one.offer).zone : "UTC" })),
    closed: closed.map((one) => ({ ...one, zone: zoneOf(one.key) })),
  };
}

/** What the clock on the wall shows there → the moment. */
async function momentOf(db: Db, clock: string, zone: string) {
  const rows = db.select({ at: sql<string>`extract(epoch from ${clock}::timestamp at time zone ${zone}) * 1000` });
  return new Date(Number((await rows.from(sql`(select 1) one`))[0]!.at));
}

/** From now on nobody can book in this time. What is booked already is in the way, and then this throws "taken". */
async function close(db: Db, { key, starts: from, ends: to }: Extract<Decide, { act: "close" }>) {
  const thing = kept.get(key);
  if (!thing) throw new Expected("failed");
  const [starts, ends] = [await momentOf(db, from, thing.zone), await momentOf(db, to, thing.zone)];
  if (starts >= ends) throw new Expected("order");
  await db.transaction(async (tx) => {
    const [closing] = await tx.insert(closings).values({ key, starts, ends }).returning();
    await hold(tx, closing!.id, [{ key, units: thing.units, count: thing.units }], { starts, ends });
  });
}

/** Only what was closed here. Anything else that holds the same thing isn't ours to give back. */
const reopen = (db: Db, id: string) =>
  db.transaction(async (tx) => {
    const gone = await tx.delete(closings).where(eq(closings.id, id)).returning();
    if (!gone.length) throw new Expected("changed");
    await letGo(tx, id);
  });

/** What staff do. */
export async function decide(db: Db, staffId: string, to: Decide) {
  if (!(await isStaff(db, staffId))) throw new Expected("failed");
  if (to.act === "close") await close(db, to);
  else if (to.act === "cancel") await cancel(db, to.id, to.version);
  else if (to.act === "accept") await accept(db, to.id, to.version);
  else await reopen(db, to.id);
}

/** Nobody answered in time. Does nothing when the booking has changed since. */
export const expire = (db: Db, id: string, version: number) =>
  db.transaction(async (tx) => {
    const now = and(eq(bookings.id, id), eq(bookings.version, version), eq(bookings.state, "asked"));
    const [gone] = await tx
      .update(bookings)
      .set({ state: "cancelled", until: null, version: version + 1 })
      .where(now)
      .returning();
    if (!gone) return;
    await letGo(tx, id);
    await tell(tx, gone, "asked");
  });
