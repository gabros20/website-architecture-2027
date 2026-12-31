# Booking a time

A visitor picks a free time at `/book/call`, without an account. Both sides get a mail with an entry for their calendar, and the guest a link to move or cancel. Staff see what is coming up at `/bookings`, close times, and say yes or no where you want to decide yourself. It is made of [holds.md](holds.md), [jobs.md](jobs.md), [limits.md](limits.md) and [staff.md](staff.md).

- **What can be booked is a line in `offers.ts`:** what it takes (a person, a room, both), how long, the break afterwards, opening hours, and the time zone of the place. Its words are in `words/booking.*.ts`, and its page is `/book/<name>`. Two offers with the same person never overlap.
- **The clock of the place counts,** through every change to summer time. Whoever sits elsewhere sees their own clock beside it.
- **No calendar account is needed.** The mail carries a calendar file, and a change moves or removes the same entry. The app decides and the calendar shows: an appointment that you enter there blocks nothing here. Close that time in `/bookings`.
- **`asks: true` makes it a question to you.** The time is kept for two days, you are reminded after half of that, and without an answer it is free again and the guest hears so. That holds when no job runs, too: only the mail is late then.
- **What looks like spam or a flood is a question as well,** kept for twelve hours. Five of them can keep a time of an offer in twelve hours, and the next ones hear that it's too much right now. So a script can't fill your calendar.
- **You decide about what you see.** When the guest has moved the booking since you opened the page, your yes is refused and you look again.
- **The link in the mail is the key to one booking.** It isn't shown on the page, so whoever types a stranger's address gets nowhere. Opening it changes nothing, because programs open links in mails. Only its buttons do.
- **A mail to a guest contains nothing that somebody typed,** or anybody could write to strangers through you. What the guest wrote is in your mail and in `/bookings`.
- **It works without scripts,** as plain forms. A static website can link to the page.
- One visitor books five times in ten minutes at most, one address three times a day. Bookings are deleted a year after they were. Say the same in your privacy notice.
- `BOOKING_TO` gets the mails, or `to` in the offer. An answer to a mail reaches the other person. In production one of the two is needed: without it your mails fail, and the alarm of [jobs.md](jobs.md) says so.
- The links are signed with `BETTER_AUTH_SECRET`. When you change it, links in older mails stop working, and those guests have to write to you.

## Before you go live

Send yourself one booking with your real mail provider before you go live, and look at it in the mail programs that your guests use. Apple Mail shows the file below the text. Gmail shows a card with the time and the buttons Yes, Maybe and No, and two things about it matter:

- **The first mail of a sender puts nothing into the calendar.** Gmail asks first, and "Yes" alone adds nothing either. Press "Add to calendar" once in your own mail. A guest may never do it, so the reminder stays important.
- **"No" on that card cancels nothing.** Gmail answers to `BOOKING_TO` by mail, and the app doesn't read mails. The mail to the guest says so. When you get such an answer, cancel it in `/bookings`.

## What is in it

| | |
| --- | --- |
| Brings along | [holds](holds.md), [jobs](jobs.md), [limits](limits.md), [staff](staff.md) |
| Pages | `/book/<offer>`, `/booking/<key>`, `/bookings` (signed in) |
| Addresses | `/api/book/<offer>`, `/api/booking/<key>` |
| Tables | `bookings`, `closings` |
| Settings | `BOOKING_TO` |
| To call from your code | `asGuest`, `book`, `changeAsGuest`, `decide`, `expire`, `keyOf`, `plan` |
| Adds itself to | `server/jobs.ts`, `server/keep.ts` |
| Tests | `src/features/booking/booking.test.ts`, `src/features/booking/times.test.ts`, `src/lib/ics.test.ts`, `tests/e2e/booking.spec.ts` |

## Where it stops

- It offers times of a day. Nights, several days and carts of things need another page.
- Opening hours are lines in a file, so changing them is a release. For a customer who does it alone, build a table and a page.
- "Any of our three colleagues" doesn't exist: each person is an offer of their own. There is no series such as every Tuesday, and no waiting list.
- It takes no money.
- Calendars are told and never read.
- `/bookings` shows the next 200.

## Build on it

- **More people:** an offer for each, with `needs: [{ key: "person:anna" }]` and her address in `to`. For a meeting of two, put both into `needs`.
- **Rooms and tools** by the hour are offers too: `needs: [{ key: "room:2" }]`, or `{ key: "tool:drill", units: 3 }` when there are three.
- **Nights, days and carts of things** need another page than a list of times, and the same `hold`. Build that page on [holds.md](holds.md) and keep the mails and the link from here.
- **Payment:** `hold` with `until`, then the money, and `hold` again without it when the money is there. [selling.md](selling.md) shows how to ask Stripe.
- **Into a chat:** call `alarm` from [jobs.md](jobs.md) or a webhook of your own in `bookingMail`. Send the time and a link, and no names.
- **Another field in the form** goes into `NewBooking`, the table, `BookingForm.tsx` and the mail to you. Never into the mail to the guest.
- **Keep:** a booking and its `hold` change in one transaction. The tests with two guests at once have to stay.

## The code

```ts title="src/features/booking/offers.ts"
import type { Locale } from "../../words/locales.ts";
import type { Need } from "../holds/store.server.ts";

export type Day = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface Offer {
  /** What it takes: a person, a room, both. Two offers with the same person can't be booked at the same time. */
  needs: Need[];
  minutes: number;
  /** Minutes afterwards that nobody can book, for a break or for cleaning. */
  gap?: number;
  /** Minutes between two times on offer. Without it the booking and its gap: with less, one booking takes two of them. */
  step?: number;
  /** Where it happens. Its clock counts, not the one of the server or the visitor. */
  zone: string;
  /** When it is open, by that clock. "26:00" is two at night. */
  hours: Partial<Record<Day, [opens: string, closes: string][]>>;
  /** Hours that somebody has to book ahead. 12 without it. */
  notice?: number;
  /** Days that can be seen and booked. 30 without it. */
  ahead?: number;
  /** You say yes or no to each one. Without it, a free time is booked at once. */
  asks?: boolean;
  /** Who hears about it. BOOKING_TO without it. */
  to?: string;
  /** The language of the mails to them. */
  locale: Locale;
}

/** What visitors can book, each at /book/<name>. A new one is a line here, and its words in words/booking.*.ts. */
export const offers = {
  call: {
    needs: [{ key: "person:me" }],
    minutes: 30,
    gap: 15,
    zone: "Europe/Budapest",
    hours: {
      mon: [["09:00", "17:00"]],
      tue: [["09:00", "17:00"]],
      wed: [["09:00", "17:00"]],
      thu: [["09:00", "17:00"]],
      fri: [
        ["09:00", "12:00"],
        ["13:00", "15:00"],
      ],
    },
    locale: "en",
  },
} satisfies Record<string, Offer>;

/** Everything that these need: how many there are of it, and by which clock it is closed. */
export const kept = keptIn(Object.values<Offer>(offers));
export function keptIn(all: Offer[]) {
  const found = new Map<string, { units: number; zone: string }>();
  for (const { needs, zone } of all)
    for (const { key, units = 1 } of needs) {
      // Otherwise the one that says more would give away what isn't there.
      if ((found.get(key)?.units ?? units) !== units)
        throw new Error(`Two offers disagree on how many ${key} there are`);
      found.set(key, { units, zone: found.get(key)?.zone ?? zone });
    }
  return found;
}

export type OfferName = keyof typeof offers;
export const isOffer = (name: string): name is OfferName => Object.hasOwn(offers, name);
export const offerOf = (name: OfferName): Offer => offers[name];
```

```ts title="src/features/booking/booking.ts"
import { z } from "../../lib/zod.ts";
import type { Locale } from "../../words/locales.ts";

/** What a visitor sends to book. `id` is made by their page: sent twice, it is still one booking. */
export const NewBooking = z.object({
  id: z.optional(z.uuid()),
  starts: z.pipe(
    z.iso.datetime(),
    z.transform((text: string) => new Date(text)),
  ),
  name: z.string().check(z.trim(), z.minLength(1, "empty"), z.maxLength(100, "tooLong")),
  email: z.string().check(z.trim(), z.maxLength(200, "tooLong"), z.email("email")),
  note: z.string().check(z.trim(), z.maxLength(2000, "tooLong")),
});
export type NewBooking = z.infer<typeof NewBooking>;

/** What a guest does with their own booking, on the page behind their link. */
export const Change = z.discriminatedUnion("act", [
  z.object({ act: z.literal("cancel") }),
  z.object({ act: z.literal("move"), starts: NewBooking.shape.starts }),
]);

export type Change = z.infer<typeof Change>;

/** What staff do. Times are written as the clock on the wall says: "2027-05-03T09:00". */
const Clock = z.iso.datetime({ local: true, offset: false, precision: -1 });
export const Decide = z.discriminatedUnion("act", [
  // `version`: how the booking was when they looked at it.
  z.object({ act: z.enum(["accept", "cancel"]), id: z.uuid(), version: z.int() }),
  z.object({ act: z.literal("open"), id: z.uuid() }),
  z.object({ act: z.literal("close"), key: z.string().check(z.maxLength(100)), starts: Clock, ends: Clock }),
]);
export type Decide = z.infer<typeof Decide>;

/** A field that people don't see. A booking with it waits until you say yes. */
export const TRAP = "website";

const formats = new Map<string, Intl.DateTimeFormat>();
/** Kept, because making one is slow and using it is not. */
function format(locale: Locale, timeZone: string, options: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify([locale, timeZone, options]);
  // 24 hours and the day before the month, as in most of Europe.
  const language = locale === "en" ? "en-GB" : locale;
  const made = formats.get(key) ?? new Intl.DateTimeFormat(language, { ...options, timeZone, hourCycle: "h23" });
  formats.set(key, made);
  return made;
}
/** "Monday 3 May". */
export const dayOf = (moment: Date, locale: Locale, zone: string) =>
  format(locale, zone, { weekday: "long", month: "long", day: "numeric" }).format(moment);
/** "Mon" and "3 May". */
export const shortDay = (moment: Date, locale: Locale, zone: string) =>
  [{ weekday: "short" } as const, { month: "short", day: "numeric" } as const].map((options) =>
    format(locale, zone, options).format(moment),
  );
/** "14:30". */
export const clockOf = (moment: Date, locale: Locale, zone: string) =>
  format(locale, zone, { hour: "2-digit", minute: "2-digit" }).format(moment);
/** "Europe/Budapest" → "Budapest". */
export const placeOf = (zone: string) => zone.split("/").at(-1)!.replaceAll("_", " ");
/** "Monday 3 May, 14:30–15:00 (Budapest)", or only when it begins. */
export function when({ starts, ends }: { starts: Date; ends?: Date }, locale: Locale, zone: string) {
  const clocks = [starts, ...(ends ? [ends] : [])].map((moment) => clockOf(moment, locale, zone));
  return `${dayOf(starts, locale, zone)}, ${clocks.join("–")} (${placeOf(zone)})`;
}
```

```ts title="src/features/booking/tables.server.ts"
import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import type { Locale } from "../../words/locales.ts";

const moment = { withTimezone: true, precision: 3 } as const;

/** Who comes, and when. That nobody else gets the time is the work of features/holds, under the same id. */
export const bookings = pgTable(
  "bookings",
  {
    id: uuid().primaryKey().defaultRandom(),
    offer: text().notNull(),
    /** Asked: it waits for your yes, and nobody else gets the time until then. */
    state: text({ enum: ["asked", "booked", "cancelled"] }).notNull(),
    starts: timestamp(moment).notNull(),
    ends: timestamp(moment).notNull(),
    /** Asked: your answer has to come by then, or the time is free again. */
    until: timestamp(moment),
    /** Counts the changes. A calendar takes the higher number, and a mail about an older one is not sent any more. */
    version: integer().default(0).notNull(),
    name: text().notNull(),
    email: text().notNull(),
    note: text().notNull(),
    /** The language of the page where it was made. The mails to the guest are in the same one. */
    locale: text().$type<Locale>().notNull(),
    /** A hash of what was sent, to know the same request when it comes again. */
    sent: text().notNull(),
    createdAt: created,
  },
  (t) => [index().on(t.ends)],
);

/** Times that staff have closed. Each holds its thing under its own id. */
export const closings = pgTable("closings", {
  id: uuid().primaryKey().defaultRandom(),
  key: text().notNull(),
  starts: timestamp(moment).notNull(),
  ends: timestamp(moment).notNull(),
});
export type Booking = typeof bookings.$inferSelect;
```

```ts title="src/features/booking/times.server.ts"
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { isFree } from "../holds/store.server.ts";
import type { Day, Offer } from "./offers.ts";

const DAYS: Day[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const minutes = (clock: string) => {
  const [hour, minute] = clock.split(":").map(Number);
  return hour! * 60 + minute!;
};

/**
 * The times that somebody can book, from `after` on. Postgres does the counting, because it knows when the clocks change
 * in each zone: 9 o'clock stays 9 o'clock. What `except` holds counts as free, for a guest who wants to move.
 */
export async function freeTimes(db: Db, offer: Offer, { except, only }: { except?: string; only?: Date } = {}) {
  const { needs, zone, gap = 0, step = offer.minutes + gap, notice = 12, ahead = 30 } = offer;
  const hours = DAYS.flatMap((day, i) =>
    (offer.hours[day] ?? []).map(([opens, closes]) => ({ day: i + 1, opens: minutes(opens), closes: minutes(closes) })),
  );
  const length = sql`make_interval(mins => ${offer.minutes}::int)`;
  const first = only ? sql`${only.toISOString()}::timestamptz` : sql`now()`;
  const last = only ? first : sql`(now() + make_interval(days => ${ahead}::int))`;
  const start = sql`times.start`;
  const free = sql`(
    select distinct extract(epoch from ${start}) * 1000 as start
    from generate_series((${first} at time zone ${zone})::date - 1, (${last} at time zone ${zone})::date, '1 day') days(day)
    join json_to_recordset(${JSON.stringify(hours)}::json) hours(day int, opens int, closes int)
      on hours.day = extract(isodow from days.day)
    cross join generate_series(
      (days.day::date + make_interval(mins => opens)) at time zone ${zone},
      (days.day::date + make_interval(mins => closes)) at time zone ${zone} - ${length},
      make_interval(mins => ${step}::int)
    ) times(start)
    where ${start} between now() + make_interval(hours => ${notice}::int) and now() + make_interval(days => ${ahead}::int)
      and ${only ? sql`${start} = ${first}` : sql`true`}
      and ${isFree(needs, start, sql`${start} + ${length} + make_interval(mins => ${gap}::int)`, except)}
  ) free`;
  const rows = await db
    .select({ start: sql<string>`start` })
    .from(free)
    .orderBy(sql`start`);
  return rows.map((row) => new Date(Number(row.start)));
}

/** Whether we offer exactly this time. A request can say anything. */
export const isOffered = async (db: Db, offer: Offer, starts: Date, except?: string) =>
  (await freeTimes(db, offer, { only: starts, ...(except && { except }) })).length === 1;
```

```ts title="src/features/booking/store.server.ts"
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { and, asc, eq, gt, ne, sql } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { Db } from "../../server/db.server.ts";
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
const keep = (tx: Db, { needs, minutes, gap = 0 }: Offer, id: string, starts: Date, until: Date | null) =>
  hold(tx, id, needs, { starts, ends: plus(starts, minutes + gap), ...(until && { until }) });

/** The same for a time that a request names. It has to be one that we offer: a request can say anything. */
async function take(tx: Db, offer: Offer, id: string, starts: Date, until: Date | null) {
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
async function tell(tx: Db, { id, version, state, starts, until }: Booking, was: Booking["state"] | null) {
  for (const to of ["guest", "owner"]) await later(tx, "bookingMail", { id, version, to, was });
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
const change = (db: Db, id: string, work: (tx: Db, was: Booking) => Promise<Partial<Booking>>, seen?: number) =>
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
  change(db, id, async (tx, { offer: name, state }) => {
    if (!isOffer(name)) throw new Expected("over");
    const offer = offerOf(name);
    // You said yes to another time.
    const now = offer.asks ? "asked" : state;
    const until = now === "asked" ? answerBy(starts) : null;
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
    if (!gone.length) throw new Expected("failed");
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
```

```ts title="src/features/booking/keep.server.ts"
import { bookings, closings } from "./tables.server.ts";

export const oldClosings = { column: closings.ends, days: 30 };
/** A year after somebody was here, nobody knows them any more. Your privacy notice has to say the same. */
export const oldBookings = { column: bookings.ends, days: 365 };
```

```ts title="src/lib/ics.ts"
export interface CalendarEvent {
  /** Stays the same for ever. With it a calendar finds the entry again. */
  uid: string;
  /** Counts the changes. A calendar ignores what is older than it has. */
  version: number;
  starts: Date;
  ends: Date;
  title: string;
  text: string;
  /** Whose event it is, and who comes. Mail programs show an invitation only when it is for the address it went to. */
  organizer?: string;
  attendee?: string;
  cancelled?: boolean;
}

const stamp = (moment: Date) => moment.toISOString().replace(/[-:]|\.\d+/g, "");
const literal = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
// An address is a mark in this format, so nothing of it may end the line or the mark.
const address = (email: string) => `mailto:${email.replace(/[\s"<>]/g, "")}`;

/** A line has 75 bytes at most. Longer ones go on after a space, and never in the middle of a letter. */
function fold(line: string) {
  const lines = [""];
  let size = 0;
  for (const letter of line) {
    const bytes = Buffer.byteLength(letter);
    if (size + bytes > 74) {
      lines.push("");
      size = 0;
    }
    lines[lines.length - 1] += letter;
    size += bytes;
  }
  return lines.join("\r\n ");
}

/**
 * A calendar file (RFC 5545). REQUEST puts an entry into the calendar of whoever gets the mail, CANCEL takes it out,
 * PUBLISH is for a file or an address to subscribe to. All times are in UTC, so it needs no description of time zones.
 */
export function ics(method: "REQUEST" | "CANCEL" | "PUBLISH", events: CalendarEvent[], now = new Date()) {
  const lines = events.flatMap((one) => [
    "BEGIN:VEVENT",
    `UID:${one.uid}`,
    `SEQUENCE:${one.version}`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(one.starts)}`,
    `DTEND:${stamp(one.ends)}`,
    `SUMMARY:${literal(one.title)}`,
    `DESCRIPTION:${literal(one.text)}`,
    `STATUS:${one.cancelled ? "CANCELLED" : "CONFIRMED"}`,
    ...(one.organizer ? [`ORGANIZER:${address(one.organizer)}`] : []),
    ...(one.attendee
      ? [`ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE:${address(one.attendee)}`]
      : []),
    "END:VEVENT",
  ]);
  const head = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//site//booking//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
  ];
  return `${[...head, ...lines, "END:VCALENDAR"].map(fold).join("\r\n")}\r\n`;
}
```

```ts title="src/features/booking/jobs.server.ts"
import { and, eq, gt, sql } from "drizzle-orm";
import { brand } from "../../lib/brand.ts";
import { ics } from "../../lib/ics.ts";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { sendMail } from "../../server/mail.server.ts";
import { bookingMails } from "../../words/booking-mails.ts";
import { type Locale, localize } from "../../words/locales.ts";
import type { Job } from "../jobs/store.server.ts";
import { when } from "./booking.ts";
import { isOffer, offerOf } from "./offers.ts";
import { expire, keyOf } from "./store.server.ts";
import { type Booking, bookings } from "./tables.server.ts";

interface About {
  id: string;
  version: number;
}

/** The booking, if it is still ahead of us and has not changed since the mail was planned. */
async function current(db: Db, { id, version }: About) {
  const isIt = and(eq(bookings.id, id), eq(bookings.version, version), gt(bookings.ends, sql`now()`));
  const [booking] = await db.select().from(bookings).where(isIt);
  return booking;
}

/** Who hears about a booking, and in which language and by which clock. */
function ownerOf({ offer: name }: Booking) {
  const offer = isOffer(name) ? offerOf(name) : null;
  const to = offer?.to ?? env().BOOKING_TO;
  if (!to && process.env.NODE_ENV === "production") throw new Error("BOOKING_TO is missing");
  return { to: to ?? "you", locale: offer?.locale ?? "en", zone: offer?.zone ?? "UTC" };
}

const address = (path: string, locale: Locale) => env().SITE_URL + localize(path, locale);

/** What both kinds of mail say. */
function facts(booking: Booking, locale: Locale) {
  const words = bookingMails[locale] ?? bookingMails.en;
  const { zone } = ownerOf(booking);
  const title = words.offers[booking.offer] ?? booking.offer;
  return {
    words,
    title,
    time: when(booking, locale, zone),
    until: booking.until && when({ starts: booking.until }, locale, zone),
  };
}

/** The mail about a change, to the guest or to you. In the calendar it adds, moves or removes the entry. */
export async function bookingMail({ id: key, data }: Job, db: Db) {
  const about = data as About & { to: "guest" | "owner"; was: Booking["state"] | null };
  const booking = await current(db, about);
  if (!booking) return;
  const { id, state, version, starts, ends, name, email, note } = booking;
  const owner = ownerOf(booking);
  const isGuest = about.to === "guest";
  const { words, title, time, until } = facts(booking, isGuest ? booking.locale : owner.locale);
  const link = isGuest ? address(`/booking/${keyOf(id)}`, booking.locale) : address("/bookings", owner.locale);
  const isMoved = about.was === state;
  // Only you read what the guest wrote. In a mail to the guest it would be a way to write to strangers.
  const { subject, text } = isGuest
    ? words.guest[state]({ title, time, link, isMoved })
    : words.owner[state]({ title, time, link, until: until ?? "", isMoved });
  const method = state === "booked" ? "REQUEST" : about.was === "booked" ? "CANCEL" : null;
  const event = {
    // Two entries, because you may be your own guest.
    uid: `${id}.${about.to}@${new URL(env().SITE_URL).host}`,
    version,
    starts,
    ends,
    // Whoever only opens the file sees nothing but its title.
    title: method === "CANCEL" ? subject : isGuest ? `${title} (${brand})` : `${title}: ${name}`,
    text: isGuest ? words.change(link) : [email, note, link].filter(Boolean).join("\n"),
    organizer: isGuest ? owner.to : (/<([^>]+)>/.exec(env().MAIL_FROM ?? "")?.[1] ?? env().MAIL_FROM ?? owner.to),
    attendee: isGuest ? email : owner.to,
    cancelled: method === "CANCEL",
  };
  await sendMail({
    to: isGuest ? email : owner.to,
    subject,
    text: isGuest ? text : [text, `${name}, ${email}`, note, link].filter(Boolean).join("\n\n"),
    replyTo: isGuest ? owner.to : email,
    key,
    calendar: method ? { method, file: ics(method, [event]) } : undefined,
  });
}
bookingMail.again = true;

/** A day before. When the servers were down so long that it would come late, it doesn't come at all. */
export async function bookingReminder({ id: key, data }: Job, db: Db) {
  const booking = await current(db, data as About);
  if (!booking || booking.state !== "booked" || booking.starts.getTime() < Date.now() + 2 * 3_600_000) return;
  const { words, title, time } = facts(booking, booking.locale);
  const link = address(`/booking/${keyOf(booking.id)}`, booking.locale);
  await sendMail({ to: booking.email, ...words.reminder({ title, time, link }), replyTo: ownerOf(booking).to, key });
}
bookingReminder.again = true;

export async function bookingExpires({ data }: Job, db: Db) {
  const { id, version } = data as About;
  await expire(db, id, version);
}
bookingExpires.again = true;
```

```ts title="src/lib/read-form.server.ts"
/** What a form has sent, or null when it is too big or not a form. A sender can lie about the length, so this counts. */
export async function readForm(request: Request, mostBytes = 64 * 1024) {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.length;
    if (size > mostBytes) return null;
    parts.push(part);
  }
  const headers = { "content-type": request.headers.get("content-type") ?? "" };
  const sent = await new Response(Buffer.concat(parts), { headers }).formData().catch(() => null);
  return (
    sent && Object.fromEntries([...sent].filter((field): field is [string, string] => typeof field[1] === "string"))
  );
}
```

```ts title="src/features/booking/answer.server.ts"
import { Expected } from "../../lib/expected.ts";
import { readForm } from "../../lib/read-form.server.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { localeOf, localize } from "../../words/locales.ts";
import { allow, visitorOf } from "../limits/store.server.ts";
import { Change, NewBooking, TRAP } from "./booking.ts";
import { isOffer, offerOf } from "./offers.ts";
import { book, changeAsGuest } from "./store.server.ts";
import { freeTimes } from "./times.server.ts";

interface Server {
  db: Db;
  wake: () => void;
}
const codeOf = (error: unknown) => {
  if (error instanceof Expected) return error.code;
  console.error(error);
  return "internal";
};
const goTo = (location: string) => new Response(null, { status: 303, headers: { location } });
/** The language of the page that sent it. */
const languageOf = (request: Request) => localeOf(URL.parse(request.headers.get("referer") ?? "")?.pathname ?? "/");

/**
 * Takes a booking from anybody, at /api/book/<offer>. With "Accept: application/json" the answer has a problem code or
 * null. A plain HTML form works too, without any script: the visitor goes back to #booked, #asked or #unsent.
 */
export async function answerBooking(request: Request, name: string, { db, wake }: Server) {
  if (!isOffer(name)) return new Response(null, { status: 404 });
  const locale = languageOf(request);
  const say = (status: number, body: { problem: string | null; state?: string; wrong?: object; times?: Date[] }) =>
    request.headers.get("accept")?.includes("application/json")
      ? Response.json(body, { status })
      : goTo(`${localize(`/book/${name}`, locale)}#${body.state ?? "unsent"}`);
  try {
    const sent = await readForm(request);
    const checked = NewBooking.safeParse(sent);
    if (!checked.success) return say(422, { problem: "failed", wrong: z.flattenError(checked.error).fieldErrors });
    const visitor = visitorOf(request);
    if (visitor && !(await allow(db, `book:${visitor}`, { most: 5, seconds: 600 })))
      return say(429, { problem: "tooMany" });
    const state = await book(db, name, checked.data, { locale, trap: sent?.[TRAP] ?? "" });
    wake();
    return say(200, { problem: null, state });
  } catch (error) {
    const problem = codeOf(error);
    if (problem === "internal") return say(500, { problem });
    // Somebody was faster. The page shows what is left, and what the visitor wrote stays.
    return say(409, { problem, ...(problem === "taken" && { times: await freeTimes(db, offerOf(name)) }) });
  }
}

/** A guest moves or cancels, at /api/booking/<key>. Only a button does that: programs open the links in a mail. */
export async function answerGuest(request: Request, key: string, { db, wake }: Server) {
  const page = localize(`/booking/${encodeURIComponent(key)}`, languageOf(request));
  const checked = Change.safeParse(await readForm(request).catch(() => null));
  if (!checked.success) return goTo(`${page}#failed`);
  try {
    await changeAsGuest(db, key, checked.data);
    wake();
    return goTo(page);
  } catch (error) {
    return goTo(`${page}#${codeOf(error)}`);
  }
}
```

```tsx title="src/features/booking/Times.tsx"
"use client";

import { useState } from "react";
import { useReady } from "../../lib/ready.ts";
import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { clockOf, dayOf, placeOf, shortDay, when } from "./booking.ts";

/** Choose a day, then a time. The time is the field "starts" of the form around it. */
export function Times({ times, zone, t }: { times: Date[]; zone: string; t: Words["booking"]["form"] }) {
  const { locale } = useLanguage();
  const isReady = useReady();
  const days = Map.groupBy(times, (time) => dayOf(time, locale, zone));
  const [chosen, setDay] = useState("");
  const day = days.has(chosen) ? chosen : [...days.keys()][0];
  const [time, setTime] = useState<Date | null>(null);
  if (!times.length) return <p className="empty">{t.none}</p>;
  // Only here, because the server doesn't know where the visitor is.
  const mine = isReady ? new Intl.DateTimeFormat().resolvedOptions().timeZone : zone;
  const isElsewhere = clockOf(times[0]!, locale, mine) !== clockOf(times[0]!, locale, zone);
  return (
    <>
      <div className="slots only-script" role="group" aria-label={t.day}>
        {[...days].map(([name, [first]]) => (
          <button
            key={name}
            type="button"
            className="slot"
            aria-pressed={name === day}
            disabled={!isReady}
            onClick={(event) => {
              // A time of the day that is no longer on the screen would be booked without anybody seeing it.
              const old = event.currentTarget.form?.querySelector<HTMLInputElement>("[name=starts]:checked");
              if (old && name !== day) old.checked = false;
              if (name !== day) setTime(null);
              setDay(name);
            }}
          >
            <small>{shortDay(first!, locale, zone)[0]} </small>
            {shortDay(first!, locale, zone)[1]}
          </button>
        ))}
      </div>
      {[...days].map(([name, open]) => (
        <fieldset className={`slots ${name === day ? "" : "other-day"}`} key={name}>
          <legend>{name}</legend>
          {open.map((one) => (
            <label className="slot" key={Number(one)}>
              <input type="radio" name="starts" value={one.toISOString()} required onChange={() => setTime(one)} />
              {clockOf(one, locale, zone)}
            </label>
          ))}
        </fieldset>
      ))}
      <p className="muted">
        {t.clock} {placeOf(zone)}
        {isElsewhere && time && (
          <>
            <br />
            {t.yours} {when({ starts: time }, locale, mine)}
          </>
        )}
      </p>
    </>
  );
}
```

```tsx title="src/features/booking/BookingForm.tsx"
"use client";

import { type SubmitEvent, useRef, useState } from "react";
import { Field } from "../../lib/Field.tsx";
import { Progress } from "../../lib/Progress.tsx";
import { z } from "../../lib/zod.ts";
import { useProblem } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { NewBooking, TRAP } from "./booking.ts";
import { Times } from "./Times.tsx";

type Wrong = Partial<Record<string, string[]>>;
type Answer = { problem: string | null; state?: "asked" | "booked"; wrong?: Wrong; times?: string[] };

const send = async (action: string, body: URLSearchParams): Promise<Answer> => {
  const answer = await fetch(action, { method: "POST", headers: { accept: "application/json" }, body });
  return (await answer.json()) as Answer;
};

const limit = (name: string, most: number) => ({ name, maxLength: most });

interface Props {
  offer: string;
  times: Date[];
  zone: string;
  t: Words["booking"]["form"];
}
/** Works without scripts too: then the browser sends it, and comes back to #booked, #asked or #unsent on this page. */
export function BookingForm({ offer, times: first, zone, t }: Props) {
  const say = useProblem();
  const id = useRef<string>(undefined);
  const [times, setTimes] = useState(first);
  const [wrong, setWrong] = useState<Wrong>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [state, setState] = useState<"open" | "sending" | "asked" | "booked">("open");
  const action = `/api/book/${offer}`;

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = [...new FormData(form)].filter((field): field is [string, string] => typeof field[1] === "string");
    const checked = NewBooking.safeParse(Object.fromEntries(fields));
    const problems: Wrong = checked.success ? {} : z.flattenError(checked.error).fieldErrors;
    setWrong(problems);
    setFailed(null);
    if (!checked.success) {
      const selector = `:is(input, textarea)[name=${Object.keys(problems)[0]}]`;
      [...form.querySelectorAll<HTMLElement>(selector)].find((field) => field.offsetParent)?.focus();
      return;
    }
    setState("sending");
    // The same number until we have an answer: a second try after a lost one is not a second booking.
    id.current ??= crypto.randomUUID();
    const body = new URLSearchParams([...fields, ["id", id.current]]);
    const answer = await send(action, body).catch((): Answer => ({ problem: "offline" }));
    if (answer.times) setTimes(answer.times.map((time) => new Date(time)));
    setWrong(answer.wrong ?? {});
    setFailed(answer.problem);
    setState(answer.state ?? "open");
  }

  if (state === "booked" || state === "asked")
    return (
      <p className="notice success" role="status">
        {t[state]}
      </p>
    );
  const error = (name: string) => wrong[name] && say(wrong[name][0]!);
  return (
    <form
      className="card stack"
      method="post"
      action={action}
      onSubmit={(event) => void submit(event)}
      ref={(form) => form?.setAttribute("novalidate", "")}
    >
      {state === "sending" && <Progress />}
      {(["booked", "asked", "unsent"] as const).map((name) => (
        <p className={`notice came-back ${name === "unsent" ? "danger" : "success"}`} id={name} key={name}>
          {t[name]}
        </p>
      ))}
      <Times times={times} zone={zone} t={t} />
      {wrong.starts && (
        <p className="notice danger" role="alert">
          {t.choose}
        </p>
      )}
      <Field label={t.name} wrong={error("name")}>
        {(props) => <input className="input" autoComplete="name" required {...limit("name", 100)} {...props} />}
      </Field>
      <Field label={t.email} wrong={error("email")}>
        {(props) => (
          <input className="input" type="email" autoComplete="email" required {...limit("email", 200)} {...props} />
        )}
      </Field>
      <Field label={t.note} wrong={error("note")}>
        {(props) => <textarea className="input" rows={3} {...limit("note", 2000)} {...props} />}
      </Field>
      <label className="trap" aria-hidden="true">
        {t.trap}
        <input name={TRAP} tabIndex={-1} autoComplete="off" />
      </label>
      {failed && (
        <p className="notice danger" role="alert">
          {say(failed)}
        </p>
      )}
      <div className="cluster">
        <button className="button main" disabled={state === "sending" || !times.length}>
          {t.send}
        </button>
      </div>
    </form>
  );
}
```

```tsx title="src/features/booking/GuestBooking.tsx"
"use client";

import { useLanguage, useProblem } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { when } from "./booking.ts";
import type { asGuest } from "./store.server.ts";
import { Times } from "./Times.tsx";

interface Props {
  link: string;
  booking: NonNullable<Awaited<ReturnType<typeof asGuest>>>;
  t: Words["booking"];
}
/** What a guest sees behind the link in their mail. Plain forms, so it works in any browser and without scripts. */
export function GuestBooking({ link, booking: { offer, state, isOpen, starts, ends, zone, times }, t }: Props) {
  const { locale } = useLanguage();
  const say = useProblem();
  const { title } = t.offers[offer as keyof typeof t.offers] ?? { title: offer };
  const action = `/api/booking/${link}`;
  return (
    <>
      <h1>{title}</h1>
      {["taken", "over", "failed", "internal"].map((problem) => (
        <p className="notice danger came-back" id={problem} key={problem}>
          {say(problem)}
        </p>
      ))}
      <p className="lead">{when({ starts, ends }, locale, zone)}</p>
      <p>
        <span className={`badge ${{ booked: "success", asked: "warning", cancelled: "danger" }[state]}`}>
          {t.guest[state]}
        </span>
      </p>
      {state !== "cancelled" && !isOpen && <p>{t.guest.over}</p>}
      {isOpen && times.length > 0 && (
        <form className="card stack" method="post" action={action}>
          <h2>{t.guest.move}</h2>
          <p className="muted">{t.guest.moveText}</p>
          <input type="hidden" name="act" value="move" />
          <Times times={times} zone={zone} t={t.form} />
          <div className="cluster">
            <button className="button main">{t.guest.moveNow}</button>
          </div>
        </form>
      )}
      {isOpen && (
        <form className="card stack" method="post" action={action}>
          <h2>{t.guest.cancel}</h2>
          <p className="muted">{t.guest.cancelText}</p>
          <input type="hidden" name="act" value="cancel" />
          <div className="cluster">
            <button className="button">{t.guest.cancelNow}</button>
          </div>
        </form>
      )}
    </>
  );
}
```

```tsx title="src/features/booking/Plan.tsx"
"use client";

import { type SubmitEvent, useState } from "react";
import { Field } from "../../lib/Field.tsx";
import { Progress } from "../../lib/Progress.tsx";
import { useReady } from "../../lib/ready.ts";
import { useLanguage, useProblem } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { type Decide, when } from "./booking.ts";
import type { plan } from "./store.server.ts";
import { useDecide } from "./useDecide.ts";

type Rows = Awaited<ReturnType<typeof plan>>;

/** What is ahead, for staff. What waits for an answer comes first. */
export function Plan({ rows: { keys, ahead, closed }, t }: { rows: Rows; t: Words["booking"] }) {
  const { locale } = useLanguage();
  const say = useProblem();
  const decide = useDecide();
  const isReady = useReady();
  const [busy, setBusy] = useState(false);
  /** The booking whose "Cancel" was clicked once. */
  const [sure, setSure] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const isOff = busy || !isReady;

  async function act(to: Decide) {
    setBusy(true);
    const problem = await decide(to);
    setFailed(problem);
    setBusy(false);
    return !problem;
  }
  async function close(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const { key, starts, ends } = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (await act({ act: "close", key: key!, starts: starts!, ends: ends! })) form.reset();
  }

  const titleOf = (offer: string) => t.offers[offer as keyof typeof t.offers]?.title ?? offer;
  const list = (some: Rows["ahead"]) =>
    some.map(({ id, version, offer, state, starts, ends, until, zone, name, email, note }) => (
      <article className="card stack" key={id}>
        <h3>{when({ starts, ends }, locale, zone)}</h3>
        <p className="cluster muted">
          <span>{titleOf(offer)}</span>
          <span>{name}</span>
          <a href={`mailto:${email}`}>{email}</a>
        </p>
        {note && <p className="note">{note}</p>}
        {until && (
          <p className="muted">
            {t.plan.until} {when({ starts: until }, locale, zone)}
          </p>
        )}
        <div className="cluster">
          {state === "asked" && (
            <button className="button main" disabled={isOff} onClick={() => void act({ act: "accept", id, version })}>
              {t.plan.accept}
            </button>
          )}
          <button
            className="button"
            disabled={isOff}
            onClick={() => (sure === id ? void act({ act: "cancel", id, version }) : setSure(id))}
          >
            {sure === id ? t.plan.sure : state === "asked" ? t.plan.decline : t.plan.cancel}
          </button>
        </div>
      </article>
    ));
  const asked = ahead.filter((one) => one.state === "asked");
  const booked = ahead.filter((one) => one.state === "booked");
  const nameOf = (key: string) => t.things[key] ?? key;
  return (
    <>
      {busy && <Progress />}
      {failed && (
        <p className="notice danger" role="alert">
          {say(failed)}
        </p>
      )}
      {asked.length > 0 && (
        <section className="stack">
          <h2>{t.plan.asked}</h2>
          {list(asked)}
        </section>
      )}
      <section className="stack">
        <h2>{t.plan.ahead}</h2>
        {booked.length ? list(booked) : <p className="empty">{t.plan.none}</p>}
      </section>
      <section className="stack">
        <h2>{t.plan.closed}</h2>
        <p className="muted">{t.plan.closedText}</p>
        {closed.map(({ id, key, starts, ends, zone }) => (
          <p className="cluster" key={id}>
            <span>
              {nameOf(key)}: {when({ starts }, locale, zone)} – {when({ starts: ends }, locale, zone)}
            </span>
            <button className="button" disabled={isOff} onClick={() => void act({ act: "open", id })}>
              {t.plan.open}
            </button>
          </p>
        ))}
        <form className="card stack" method="post" onSubmit={(event) => void close(event)}>
          <Field label={t.plan.thing}>
            {(props) => (
              <select className="input" name="key" {...props}>
                {keys.map((key) => (
                  <option key={key} value={key}>
                    {nameOf(key)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={t.plan.from}>
            {(props) => <input className="input" type="datetime-local" name="starts" required {...props} />}
          </Field>
          <Field label={t.plan.to}>
            {(props) => <input className="input" type="datetime-local" name="ends" required {...props} />}
          </Field>
          <div className="cluster">
            <button className="button" disabled={isOff}>
              {t.plan.close}
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
```

```css title="src/features/booking/booking.css"
/* Days and times to choose from, as many in a row as there is room for. */
.slots {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(4.25rem, 1fr));
  gap: var(--space-2);
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
.slots legend {
  margin-block-end: var(--space-2);
  padding: 0;
  font-weight: 550;
}
.slots.other-day {
  display: none;
}
/* Without scripts nobody can choose a day, so all of them are open. */
@media (scripting: none) {
  .slots.other-day {
    display: grid;
  }
  .slots.only-script {
    display: none;
  }
}
.slot {
  position: relative;
  display: grid;
  place-content: center;
  min-height: var(--measure-control);
  padding: var(--space-2) var(--space-1);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  background: none;
  color: inherit;
  font: inherit;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
  text-align: center;
  white-space: nowrap;
  cursor: pointer;
}
.slot small {
  color: var(--color-text-muted);
  font-size: var(--step--1);
}
.slot:hover {
  background: var(--color-surface-sunken);
}
.slot[aria-pressed="true"],
.slot:has(:checked) {
  border-color: var(--color-accent);
  box-shadow: inset 0 0 0 1px var(--color-accent);
  font-weight: 650;
}
/* It covers the whole button, so a finger always hits it. */
.slot input {
  position: absolute;
  inset: 0;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
.slot:has(:focus-visible) {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
.note {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
```

```css title="src/styles/open-form.css"
/* For forms that anybody may send. */
/* A form that was sent without a script comes back to #sent or #unsent. */
.came-back:not(:target) {
  display: none;
}
/* Not display: none, because programs that fill in forms look for that. */
.trap {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
```

```ts title="src/features/booking/functions.ts" only="tanstack"
import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { wake } from "../jobs/wake.server.ts";
import { isStaff } from "../staff/store.server.ts";
import { Decide } from "./booking.ts";
import { isOffer, offerOf } from "./offers.ts";
import { asGuest, decide, plan } from "./store.server.ts";
import { freeTimes } from "./times.server.ts";

/** For everybody. */
export const readTimes = createServerFn()
  .validator(z.object({ offer: z.string() }))
  .handler(async ({ data }) => {
    if (!isOffer(data.offer)) throw notFound();
    const offer = offerOf(data.offer);
    return { offer: data.offer, zone: offer.zone, times: await freeTimes(await getDb(), offer) };
  });

/** For whoever has the link. */
export const readBooking = createServerFn()
  .validator(z.object({ key: z.string() }))
  .handler(async ({ data }) => {
    const booking = await asGuest(await getDb(), data.key);
    if (!booking) throw notFound();
    return booking;
  });

export const readPlan = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const db = await getDb();
    if (!(await isStaff(db, context.user.id))) throw notFound();
    return plan(db, context.user.id);
  });

export const decideBooking = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Decide)
  .handler(async ({ data, context }) => {
    await decide(await getDb(), context.user.id, data);
    wake();
  });
```

```ts title="src/features/booking/useDecide.ts" only="tanstack"
import { useRouter } from "@tanstack/react-router";
import type { Decide } from "./booking.ts";
import { decideBooking } from "./functions.ts";

/** Does something with a booking, brings the page up to date, and gives the code of the problem or null. */
export function useDecide() {
  const router = useRouter();
  return async (data: Decide) => {
    try {
      await decideBooking({ data });
      await router.invalidate();
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "failed";
    }
  };
}
```

```tsx title="src/routes/book/$offer.tsx"
import { createFileRoute } from "@tanstack/react-router";
import { BookingForm } from "../../features/booking/BookingForm.tsx";
import { readTimes } from "../../features/booking/functions.ts";
import { seo } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

export const Route = createFileRoute("/book/$offer")({
  loader: ({ params }) => readTimes({ data: { offer: params.offer } }),
  head: ({ loaderData, matches, match }) =>
    loaderData
      ? seo({
          matches,
          match,
          path: `/book/${loaderData.offer}`,
          ...match.context.words.booking.offers[loaderData.offer],
        })
      : {},
  component: Book,
});

function Book() {
  const { offer, times, zone } = Route.useLoaderData();
  const t = useWords().booking;
  return (
    <div className="page section stack">
      <h1>{t.offers[offer].title}</h1>
      <p className="muted lead">{t.offers[offer].description}</p>
      <BookingForm offer={offer} times={times} zone={zone} t={t.form} />
    </div>
  );
}
```

```tsx title="src/routes/booking/$key.tsx"
import { createFileRoute, Link } from "@tanstack/react-router";
import { readBooking } from "../../features/booking/functions.ts";
import { GuestBooking } from "../../features/booking/GuestBooking.tsx";
import { isOffer } from "../../features/booking/offers.ts";
import { unlisted } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

/** For the guest, behind the link in their mail. */
export const Route = createFileRoute("/booking/$key")({
  loader: ({ params }) => readBooking({ data: { key: params.key } }),
  head: ({ match }) => unlisted(match.context.words.booking.plan.title),
  component: Guest,
});

function Guest() {
  const booking = Route.useLoaderData();
  const t = useWords().booking;
  return (
    <div className="page section stack">
      <GuestBooking link={Route.useParams().key} booking={booking} t={t} />
      {!booking.isOpen && isOffer(booking.offer) && (
        <Link className="button" to="/book/$offer" params={{ offer: booking.offer }}>
          {t.guest.again}
        </Link>
      )}
    </div>
  );
}
```

```tsx title="src/routes/_signed-in/bookings.tsx"
import { createFileRoute } from "@tanstack/react-router";
import { readPlan } from "../../features/booking/functions.ts";
import { Plan } from "../../features/booking/Plan.tsx";
import { titled } from "../../lib/seo.ts";

/** Only for staff. For everybody else there is no such page. */
export const Route = createFileRoute("/_signed-in/bookings")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.booking.plan.title) }] }),
  loader: () => readPlan(),
  component: Bookings,
});

function Bookings() {
  const t = Route.useRouteContext().words.booking;
  return (
    <div className="page section stack">
      <h1>{t.plan.title}</h1>
      <Plan rows={Route.useLoaderData()} t={t} />
    </div>
  );
}
```

```ts title="src/routes/api/book/$offer.ts"
import { createFileRoute } from "@tanstack/react-router";
import { answerBooking } from "../../../features/booking/answer.server.ts";
import { wake } from "../../../features/jobs/wake.server.ts";
import { getDb } from "../../../server/db.server.ts";

/** Takes a booking from anybody, see features/booking/offers.ts. */
export const Route = createFileRoute("/api/book/$offer")({
  server: {
    handlers: {
      POST: async ({ request, params }) => answerBooking(request, params.offer, { db: await getDb(), wake }),
    },
  },
});
```

```ts title="src/routes/api/booking/$key.ts"
import { createFileRoute } from "@tanstack/react-router";
import { answerGuest } from "../../../features/booking/answer.server.ts";
import { wake } from "../../../features/jobs/wake.server.ts";
import { getDb } from "../../../server/db.server.ts";

/** A guest moves or cancels their booking. */
export const Route = createFileRoute("/api/booking/$key")({
  server: {
    handlers: {
      POST: async ({ request, params }) => answerGuest(request, params.key, { db: await getDb(), wake }),
    },
  },
});
```

```ts title="src/features/booking/actions.ts" only="nextjs"
"use server";

import { getDb } from "../../server/db.server.ts";
import { change } from "../account/change.server.ts";
import { wake } from "../jobs/wake.server.ts";
import { Decide } from "./booking.ts";
import { decide } from "./store.server.ts";

export const decideBooking = change(Decide, async (to, user) => {
  await decide(await getDb(), user.id, to);
  wake();
});
```

```ts title="src/features/booking/useDecide.ts" only="nextjs"
import { lost } from "../../lib/lost.ts";
import { decideBooking } from "./actions.ts";
import type { Decide } from "./booking.ts";

const decide = (to: Decide) => decideBooking(to).catch(lost);

/** Does something with a booking, brings the page up to date, and gives the code of the problem or null. */
export const useDecide = () => decide;
```

```tsx title="src/app/[lang]/book/[offer]/page.tsx"
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BookingForm } from "../../../../features/booking/BookingForm.tsx";
import { isOffer, offerOf } from "../../../../features/booking/offers.ts";
import { freeTimes } from "../../../../features/booking/times.server.ts";
import { seo } from "../../../../lib/seo.ts";
import { getDb } from "../../../../server/db.server.ts";
import { getWords } from "../../../../words/index.ts";

type Props = PageProps<"/[lang]/book/[offer]">;

export async function generateMetadata({ params }: Props) {
  const [{ offer }, words] = await Promise.all([params, getWords()]);
  return isOffer(offer) ? seo({ path: `/book/${offer}`, ...words.booking.offers[offer] }) : {};
}

export default async function Book({ params }: Props) {
  await connection();
  const [{ offer }, words] = await Promise.all([params, getWords()]);
  if (!isOffer(offer)) notFound();
  const { form, offers } = words.booking;
  const { zone } = offerOf(offer);
  return (
    <div className="page section stack">
      <h1>{offers[offer].title}</h1>
      <p className="muted lead">{offers[offer].description}</p>
      <BookingForm offer={offer} times={await freeTimes(await getDb(), offerOf(offer))} zone={zone} t={form} />
    </div>
  );
}
```

```tsx title="src/app/[lang]/booking/[key]/page.tsx"
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { GuestBooking } from "../../../../features/booking/GuestBooking.tsx";
import { isOffer } from "../../../../features/booking/offers.ts";
import { asGuest } from "../../../../features/booking/store.server.ts";
import { Link } from "../../../../lib/Link.tsx";
import { unlisted } from "../../../../lib/seo.ts";
import { getDb } from "../../../../server/db.server.ts";
import { getWords } from "../../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).booking.plan.title);

/** For the guest, behind the link in their mail. */
export default async function Guest({ params }: PageProps<"/[lang]/booking/[key]">) {
  await connection();
  const [{ key }, words, db] = await Promise.all([params, getWords(), getDb()]);
  const booking = await asGuest(db, key);
  if (!booking) notFound();
  return (
    <div className="page section stack">
      <GuestBooking link={key} booking={booking} t={words.booking} />
      {!booking.isOpen && isOffer(booking.offer) && (
        <Link className="button" href={`/book/${booking.offer}`}>
          {words.booking.guest.again}
        </Link>
      )}
    </div>
  );
}
```

```tsx title="src/app/[lang]/bookings/page.tsx"
import { notFound } from "next/navigation";
import { visitor } from "../../../features/account/page.server.ts";
import { Plan } from "../../../features/booking/Plan.tsx";
import { plan } from "../../../features/booking/store.server.ts";
import { isStaff } from "../../../features/staff/store.server.ts";
import { unlisted } from "../../../lib/seo.ts";
import { getDb } from "../../../server/db.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).booking.plan.title);

/** Only for staff. For everybody else there is no such page. */
export default async function Bookings() {
  const [user, words, db] = await Promise.all([visitor("/bookings"), getWords(), getDb()]);
  if (!(await isStaff(db, user.id))) notFound();
  const t = words.booking;
  return (
    <div className="page section stack">
      <h1>{t.plan.title}</h1>
      <Plan rows={await plan(db, user.id)} t={t} />
    </div>
  );
}
```

```ts title="src/app/api/book/[offer]/route.ts"
import { answerBooking } from "../../../../features/booking/answer.server.ts";
import { wake } from "../../../../features/jobs/wake.server.ts";
import { getDb } from "../../../../server/db.server.ts";

/** Takes a booking from anybody, see features/booking/offers.ts. */
export async function POST(request: Request, { params }: { params: Promise<{ offer: string }> }) {
  return answerBooking(request, (await params).offer, { db: await getDb(), wake });
}
```

```ts title="src/app/api/booking/[key]/route.ts"
import { answerGuest } from "../../../../features/booking/answer.server.ts";
import { wake } from "../../../../features/jobs/wake.server.ts";
import { getDb } from "../../../../server/db.server.ts";

/** A guest moves or cancels their booking. */
export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  return answerGuest(request, (await params).key, { db: await getDb(), wake });
}
```

```ts title="src/words/booking.en.ts"
// Booking a time, the page of a guest, and the plan for staff.
export const booking = {
  /** A line for each offer in features/booking/offers.ts. */
  offers: {
    call: { title: "A call, 30 minutes", description: "Pick a time and tell us what it is about. We call you." },
  },
  /** What staff can close, by its key in offers.ts. */
  things: { "person:me": "My calendar" } as Record<string, string>,
  form: {
    day: "Day",
    clock: "All times by the clock in",
    yours: "On your clock:",
    none: "Nothing is free at the moment. Look again in a few days.",
    name: "Your name",
    email: "Your email",
    note: "What is it about?",
    trap: "Leave this field empty",
    send: "Book this time",
    choose: "Choose a time first.",
    booked: "It's booked. The details are on their way to you by email, with a link to move or cancel it.",
    asked: "We've got your request, and the time is kept for you. You'll hear from us by email.",
    unsent: "That didn't work. Check the fields, choose another time or try again in a few minutes.",
  },
  guest: {
    booked: "Booked",
    asked: "Waiting for our answer",
    cancelled: "Cancelled",
    over: "This time is over.",
    move: "Another time",
    moveText: "Your old time stays yours until the new one is booked.",
    moveNow: "Move it there",
    cancel: "Can't come?",
    cancelText: "Then the time is free for somebody else.",
    cancelNow: "Cancel the booking",
    again: "Book a new time",
  },
  plan: {
    title: "Bookings",
    asked: "Waiting for your answer",
    until: "Answer by",
    accept: "Accept",
    decline: "Decline",
    ahead: "Coming up",
    none: "Nobody has booked yet.",
    cancel: "Cancel",
    sure: "Really cancel?",
    closed: "Closed",
    closedText: "Nobody can book in this time. What is booked already stays, so cancel that first.",
    thing: "What",
    from: "From",
    to: "Until",
    close: "Close",
    open: "Open again",
  },
};

export const bookingProblems = {
  changed: "This has changed since you opened the page. Load it again and look once more.",
  sentBefore: "You've sent this form already. Look at your mail, or load the page again to book another time.",
  over: "This booking can't be changed any more.",
  order: "The end has to be after the beginning.",
};
```

```ts title="src/words/booking.hu.ts"
// Időpontfoglalás, a vendég oldala, és a naptár a munkatársaknak.
import type { booking as en } from "./booking.en.ts";

export const booking: typeof en = {
  offers: {
    call: {
      title: "Telefonhívás, 30 perc",
      description: "Válassz időpontot, írd meg, miről lenne szó, és felhívunk.",
    },
  },
  things: { "person:me": "A naptáram" },
  form: {
    day: "Nap",
    clock: "Helyi idő szerint:",
    yours: "A te órád szerint:",
    none: "Most nincs szabad időpont. Nézz vissza pár nap múlva.",
    name: "Neved",
    email: "E-mail-címed",
    note: "Miről lenne szó?",
    trap: "Ezt a mezőt hagyd üresen",
    send: "Időpont lefoglalása",
    choose: "Előbb válassz időpontot.",
    booked: "Lefoglaltuk. A részleteket e-mailben küldjük, és a levélben lévő linken módosíthatod vagy lemondhatod.",
    asked: "Megkaptuk a kérésedet, addig fenntartjuk neked az időpontot. E-mailben válaszolunk.",
    unsent: "Ez nem sikerült. Nézd át a mezőket, válassz másik időpontot, vagy próbáld újra pár perc múlva.",
  },
  guest: {
    booked: "Lefoglalva",
    asked: "A válaszunkra vár",
    cancelled: "Lemondva",
    over: "Ez az időpont már elmúlt.",
    move: "Másik időpont",
    moveText: "A régi időpontod addig a tiéd, amíg az újat le nem foglaltuk.",
    moveNow: "Áthelyezés",
    cancel: "Mégsem jó?",
    cancelText: "Ha lemondod, másnak lesz szabad ez az időpont.",
    cancelNow: "Foglalás lemondása",
    again: "Új időpont foglalása",
  },
  plan: {
    title: "Foglalások",
    asked: "A válaszodra vár",
    until: "Válaszolj eddig:",
    accept: "Elfogadás",
    decline: "Elutasítás",
    ahead: "Közelgő foglalások",
    none: "Még senki sem foglalt.",
    cancel: "Lemondás",
    sure: "Biztosan lemondod?",
    closed: "Zárva",
    closedText: "Ilyenkor senki sem foglalhat. A meglévő foglalás megmarad, úgyhogy azt előbb mondd le.",
    thing: "Mit zársz le?",
    from: "Mettől",
    to: "Meddig",
    close: "Lezárás",
    open: "Újranyitás",
  },
};

export const bookingProblems = {
  changed: "Ez megváltozott, mióta megnyitottad az oldalt. Töltsd be újra, és nézd meg még egyszer.",
  sentBefore:
    "Ezt az űrlapot már elküldted. Nézd meg a leveleidet, vagy töltsd be újra az oldalt, ha másik időpontot is foglalnál.",
  over: "Ezen a foglaláson már nem lehet változtatni.",
  order: "A vége legyen később, mint az eleje.",
};
```

```ts title="src/words/booking-mails.ts"
// The mails about a booking. A guest gets nothing that somebody typed, or anybody could write to strangers through us.
import { brand } from "../lib/brand.ts";
import { booking as en } from "./booking.en.ts";
import { booking as hu } from "./booking.hu.ts"; // hungarian

interface Facts {
  title: string;
  time: string;
  link: string;
  /** To you, about a question: when your answer has to come. */
  until: string;
  /** Another time than before. */
  isMoved: boolean;
}
type Guest = Omit<Facts, "until">;
type Reminder = Pick<Facts, "title" | "time" | "link">;
const titles = (offers: Record<string, { title: string }>): Record<string, string> =>
  Object.fromEntries(Object.entries(offers).map(([name, { title }]) => [name, title]));

const english = {
  offers: titles(en.offers),
  change: (link: string) => `Another time, or cancel:\n${link}`,
  reminder: ({ title, time, link }: Reminder) => ({
    subject: `Reminder: ${title}`,
    text: `${title}\n${time}\n\nCan't come? Please move or cancel it here, so somebody else gets the time:\n${link}`,
  }),
  guest: {
    booked: ({ title, time, link, isMoved }: Guest) => ({
      subject: `${isMoved ? "New time" : "Booked"}: ${title}`,
      text: `${isMoved ? "Your booking has moved." : "Your booking is confirmed."}\n\n${title}\n${time}\n\n"No" in your calendar doesn't cancel it. You can move or cancel it here:\n${link}\n\nIf you didn't book at ${brand}, somebody typed your address by mistake. Cancel it with the same link.`,
    }),
    asked: ({ title, time, link }: Guest) => ({
      subject: `We've got your request: ${title}`,
      text: `${title}\n${time}\n\nIt isn't confirmed yet. The time is kept for you, and we'll write as soon as we know.\n\nYou can move or cancel it here:\n${link}`,
    }),
    cancelled: ({ title, time }: Guest) => ({
      subject: `Cancelled: ${title}`,
      text: `This one doesn't take place:\n\n${title}\n${time}`,
    }),
  },
  owner: {
    booked: ({ title, time, isMoved }: Facts) => ({
      subject: `${isMoved ? "Moved" : "New booking"}: ${title}`,
      text: `${title}\n${time}`,
    }),
    asked: ({ title, time, until }: Facts) => ({
      subject: `Yes or no? ${title}`,
      text: `Somebody asks for this time. Say yes or no in your bookings by ${until}. After that it's free again, and we tell the guest.\n\n${title}\n${time}`,
    }),
    cancelled: ({ title, time }: Facts) => ({
      subject: `Cancelled: ${title}`,
      text: `This time is free again:\n\n${title}\n${time}`,
    }),
  },
};

export const bookingMails = {
  en: english,
  // hungarian:start
  hu: {
    offers: titles(hu.offers),
    change: (link: string) => `Módosítás vagy lemondás:\n${link}`,
    reminder: ({ title, time, link }) => ({
      subject: `Emlékeztető: ${title}`,
      text: `${title}\n${time}\n\nMégsem jó? Itt módosíthatod vagy lemondhatod, hogy másnak jusson az időpont:\n${link}`,
    }),
    guest: {
      booked: ({ title, time, link, isMoved }) => ({
        subject: `${isMoved ? "Új időpont" : "Lefoglalva"}: ${title}`,
        text: `${isMoved ? "Áthelyeztük a foglalásodat." : "Lefoglaltuk az időpontodat."}\n\n${title}\n${time}\n\nA naptárban adott „Nem” még nem lemondás. Módosítani és lemondani itt tudsz:\n${link}\n\nHa nem te foglaltál (${brand}), valaki tévedésből a te címedet írta be. Ugyanezen a linken lemondhatod.`,
      }),
      asked: ({ title, time, link }) => ({
        subject: `Megkaptuk a kérésedet: ${title}`,
        text: `${title}\n${time}\n\nEz még nem végleges. Fenntartjuk neked az időpontot, és írunk, amint biztosat tudunk.\n\nItt módosíthatod vagy lemondhatod:\n${link}`,
      }),
      cancelled: ({ title, time }) => ({
        subject: `Lemondva: ${title}`,
        text: `Ez az időpont elmarad:\n\n${title}\n${time}`,
      }),
    },
    owner: {
      booked: ({ title, time, isMoved }) => ({
        subject: `${isMoved ? "Áthelyezett foglalás" : "Új foglalás"}: ${title}`,
        text: `${title}\n${time}`,
      }),
      asked: ({ title, time, until }) => ({
        subject: `Jó lesz? ${title}`,
        text: `Valaki ezt az időpontot kéri. A foglalásaid között fogadhatod el vagy utasíthatod el. Határidő: ${until}. Utána az időpont újra szabad, és szólunk a vendégnek.\n\n${title}\n${time}`,
      }),
      cancelled: ({ title, time }) => ({
        subject: `Lemondva: ${title}`,
        text: `Ez az időpont újra szabad:\n\n${title}\n${time}`,
      }),
    },
  } satisfies typeof english,
  // hungarian:end
};
```

```ts into="src/words/en.ts" after='import { account, links, signIn } from "./account.en.ts";'
import { booking, bookingProblems } from "./booking.en.ts";
```

```ts into="src/words/en.ts" after="  account,"
  booking,
```

```ts into="src/words/en.ts" after="  problems: {"
    ...bookingProblems,
```

```ts into="src/words/hu.ts" after='import { account, links, signIn } from "./account.hu.ts";'
import { booking, bookingProblems } from "./booking.hu.ts";
```

```ts into="src/words/hu.ts" after="  account,"
  booking,
```

```ts into="src/words/hu.ts" after="  problems: {"
    ...bookingProblems,
```

```css into="src/styles/index.css" after='@import "./site.css";'
@import "../features/booking/booking.css";
```

```css into="src/styles/index.css" after='@import "./site.css";'
@import "./open-form.css";
```

```ts into="src/routes/sitemap[.]xml.ts" only="tanstack" after='sitemap(["/"'
, "/book/call"
```

```ts into="src/app/sitemap.ts" only="nextjs" after='const pages = ["/"'
, "/book/call"
```

```json into="package.json"
{
  "config": {
    "pages": ["/book/call", "/hu/book/call"],
    "preview": { "BOOKING_TO": "host@example.com" }
  }
}
```

```sh into=".env.example"
# Who hears about bookings, and whom guests write to.
BOOKING_TO=
```

```ts title="src/lib/ics.test.ts"
import { expect, test } from "bun:test";
import { ics } from "./ics.ts";

const event = {
  uid: "1@site.example",
  version: 2,
  starts: new Date("2027-05-03T07:00:00Z"),
  ends: new Date("2027-05-03T07:30:00Z"),
  title: "Call",
  text: "Hello",
  organizer: "owner@site.example",
  attendee: "ada@example.com",
};
const lines = (file: string) => file.replaceAll("\r\n ", "").split("\r\n");

test("a file has the entry, its version and who it is for", () => {
  const file = lines(ics("REQUEST", [event], new Date("2027-01-01T00:00:00Z")));
  for (const line of [
    "METHOD:REQUEST",
    "UID:1@site.example",
    "SEQUENCE:2",
    "DTSTART:20270503T070000Z",
    "STATUS:CONFIRMED",
  ])
    expect(file).toContain(line);
  expect(file.find((line) => line.startsWith("ATTENDEE"))).toEndWith(":mailto:ada@example.com");
  expect(lines(ics("CANCEL", [{ ...event, cancelled: true }]))).toContain("STATUS:CANCELLED");
});

test("nothing that somebody typed can add a line of its own", () => {
  const evil = "x\r\nATTENDEE:mailto:eve@example.com";
  const file = lines(
    ics("REQUEST", [{ ...event, title: evil, text: `a;b,c\\d\n${evil}`, attendee: `ada@example.com${evil}` }]),
  );
  expect(file.filter((line) => line.startsWith("ATTENDEE"))).toHaveLength(1);
  expect(file).toContain("DESCRIPTION:a\\;b\\,c\\\\d\\nx\\nATTENDEE:mailto:eve@example.com");
});

test("long lines are cut at 75 bytes, and letters stay whole", () => {
  const title = "Árvíztűrő tükörfúrógép 🙂 ".repeat(10).trim();
  const file = ics("PUBLISH", [{ ...event, title }]);
  for (const line of file.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  expect(lines(file)).toContain(`SUMMARY:${title}`);
});
```

```ts title="src/features/booking/times.test.ts"
import { beforeAll, beforeEach, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { hold } from "../holds/store.server.ts";
import { claims } from "../holds/tables.server.ts";
import type { Offer } from "./offers.ts";
import { freeTimes, isOffered } from "./times.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  await db.delete(claims);
});

const needs = [{ key: "person:anna" }];
const always = { mon: [["09:00", "17:00"]], tue: [["09:00", "17:00"]], wed: [["09:00", "17:00"]] } as Offer["hours"];
const everyDay: Offer["hours"] = { ...always, thu: always.mon!, fri: always.mon!, sat: always.mon!, sun: always.mon! };
const offer: Offer = {
  needs,
  minutes: 60,
  zone: "Europe/Budapest",
  hours: everyDay,
  notice: 0,
  ahead: 400,
  locale: "en",
};
const clock = (moment: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(moment);

for (const zone of ["Europe/Budapest", "America/New_York", "Asia/Kolkata", "Australia/Lord_Howe"])
  test(`nine o'clock is nine o'clock all year in ${zone}`, async () => {
    const times = await freeTimes(db, { ...offer, zone });
    expect(times.length).toBeGreaterThan(399 * 8);
    const first = new Set(times.map((time) => clock(time, zone)));
    expect([...first].toSorted()).toEqual(["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00"]);
  });

test("a night over midnight, and the hour that the clocks skip", async () => {
  const night: Offer["hours"] = Object.fromEntries(Object.keys(everyDay).map((day) => [day, [["22:00", "26:00"]]]));
  const times = await freeTimes(db, { ...offer, hours: night });
  const seen = times.map((time) => clock(time, offer.zone));
  // In autumn there are two hours that begin at two. It is open until the second one.
  expect(seen.filter((time) => time === "02:00").length).toBeLessThanOrEqual(2);
  expect([...new Set(seen)].filter((time) => time !== "02:00").toSorted()).toEqual([
    "00:00",
    "01:00",
    "22:00",
    "23:00",
  ]);
  expect(new Set(times.map(Number)).size).toBe(times.length);
});

test("what is taken is not on offer, and the break after it neither", async () => {
  const withBreak = { ...offer, gap: 15, step: 15 };
  const [first] = await freeTimes(db, withBreak);
  const at = (minutes: number) => new Date(first!.getTime() + minutes * 60_000);
  const holder = crypto.randomUUID();
  await hold(db, holder, needs, { starts: first!, ends: at(75) });
  expect(await isOffered(db, withBreak, first!)).toBe(false);
  expect(await isOffered(db, withBreak, at(60))).toBe(false);
  expect(await isOffered(db, withBreak, at(75))).toBe(
    clock(at(75), offer.zone) <= "16:00" && clock(at(75), offer.zone) >= "09:00",
  );
  expect(await isOffered(db, withBreak, first!, holder)).toBe(true);
});

test("only what we offer can be booked: not a time in between, too soon or too far", async () => {
  const [first] = await freeTimes(db, offer);
  expect(await isOffered(db, offer, first!)).toBe(true);
  expect(await isOffered(db, offer, new Date(first!.getTime() + 60_000))).toBe(false);
  expect(await isOffered(db, offer, new Date(first!.getTime() - 366 * 86_400_000))).toBe(false);
  expect(await isOffered(db, { ...offer, notice: 24 * 30 }, first!)).toBe(false);
  expect(await isOffered(db, { ...offer, ahead: 1 }, new Date(first!.getTime() + 5 * 86_400_000))).toBe(false);
});
```

```ts title="src/features/booking/booking.test.ts"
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
import { asGuest, changeAsGuest, decide, expire, keyOf, MOST, plan } from "./store.server.ts";
import { bookings, closings } from "./tables.server.ts";
import { freeTimes } from "./times.server.ts";

let db: Db;
const offer: Offer = offers.call;
const before = { ...offer };
const send = spyOn(mails, "sendMail").mockImplementation(() => Promise.resolve());
const quiet = spyOn(console, "error").mockImplementation(() => {});
beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values(["ada", "eve"].map((id) => ({ id, name: id, email: `${id}@example.com` })));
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
  await expect(decide(db, "ada", { act: "open", id })).rejects.toThrow("failed");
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
  await expect(decide(db, "ada", { act: "open", id: loan })).rejects.toThrow("failed");
  expect(await db.$count(claims)).toBe(1);
});

const drill = (units: number): Offer => ({ ...offer, needs: [{ key: "tool:drill", units }] });
test("two offers that disagree on how many there are stop the start", () => {
  expect(keptIn([drill(3), drill(3)]).get("tool:drill")).toMatchObject({ units: 3 });
  expect(() => keptIn([drill(3), drill(2)])).toThrow("tool:drill");
});
```

```ts title="tests/e2e/booking.spec.ts"
import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { alert, linkFor, open, type Person, signIn, test } from "./person.ts";
import { boss } from "./staff.ts";

// Tests run at the same time and want the same calendar, so each one takes a time from the middle of a day of its own.
const day = () => 2 + Math.floor(Math.random() * 14);
const choice = (page: Page) => page.locator("fieldset:not(.other-day) .slot");

async function choose(page: Page) {
  const days = page.getByRole("group", { name: "Day", exact: true }).getByRole("button");
  await days.nth(day() % (await days.count())).click();
  const free = choice(page);
  const one = free.nth(Math.floor(Math.random() * (await free.count())));
  const clock = (await one.textContent())!;
  await one.click();
  return clock;
}
async function book(page: Page, { name, email }: Person) {
  // Somebody else may be faster. Then the page says so, and there are other times.
  await expect(async () => {
    await choose(page);
    await page.getByLabel("Your name").fill(name);
    await page.getByLabel("Your email").fill(email);
    await page.getByLabel("What is it about?").fill("A new roof");
    await page.getByRole("button", { name: "Book this time" }).click();
    await expect(page.getByRole("status")).toContainText("It's booked.", { timeout: 2000 });
  }).toPass();
}

test("a visitor books, moves and cancels with the link in the mail", async ({ page, person }) => {
  test.slow();
  await open(page, "/book/call");
  await page.getByRole("button", { name: "Book this time" }).click();
  await expect(alert(page)).toContainText("Choose a time first.");
  await book(page, person);

  await open(page, await linkFor(page, person));
  await expect(page.getByText("Booked", { exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const was = await page.locator(".lead").textContent();
  await expect(async () => {
    await page.waitForLoadState("networkidle");
    await choose(page);
    await page.getByRole("button", { name: "Move it there" }).click();
    await expect(page.locator(".lead")).not.toHaveText(was!, { timeout: 2000 });
  }).toPass();
  await expect(page).toHaveURL(/\/booking\/[\w-]+$/);
  await linkFor(page, person, 2);

  await page.getByRole("button", { name: "Cancel the booking" }).click();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel the booking" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Book a new time" })).toBeVisible();
});

test("another day means that no time is chosen", async ({ page, person }) => {
  await open(page, "/book/call");
  const days = page.getByRole("group", { name: "Day", exact: true }).getByRole("button");
  await days.nth(1).click();
  await choice(page).first().click();
  await days.nth(2).click();
  await page.getByLabel("Your name").fill(person.name);
  await page.getByLabel("Your email").fill(person.email);
  await page.getByRole("button", { name: "Book this time" }).click();
  await expect(alert(page)).toContainText("Choose a time first.");
});

test("when somebody was faster the page says so, and keeps what was typed", async ({ page, person }) => {
  await open(page, "/book/call");
  await choose(page);
  const taken = await page.locator("[name=starts]:checked").getAttribute("value");
  const form = { starts: taken!, name: "Eve", email: `${crypto.randomUUID()}@example.com`, note: "" };
  await page.request.post("/api/book/call", { form, headers: { accept: "application/json" } });
  await page.getByLabel("Your name").fill(person.name);
  await page.getByLabel("Your email").fill(person.email);
  await page.getByRole("button", { name: "Book this time" }).click();
  await expect(alert(page)).toContainText("Somebody else has this now.");
  await expect(page.getByLabel("Your name")).toHaveValue(person.name);
  await expect(page.locator(`[name=starts][value="${taken}"]`)).toHaveCount(0);
});

test.describe("somebody in another country", () => {
  test.use({ timezoneId: "America/New_York" });
  test("sees their own clock too", async ({ page }) => {
    await open(page, "/book/call");
    await choose(page);
    await expect(page.getByText("On your clock:")).toContainText("(New York)");
  });
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("booking and cancelling work too", async ({ page, person }) => {
    await expect(async () => {
      await page.goto("/book/call");
      await expect(page.getByRole("group", { name: "Day", exact: true })).toBeHidden();
      const free = page.locator("fieldset .slot");
      await free.nth(Math.floor(Math.random() * (await free.count()))).click();
      await page.getByLabel("Your name").fill(person.name);
      await page.getByLabel("Your email").fill(person.email);
      await page.getByRole("button", { name: "Book this time" }).click();
      await expect(page).toHaveURL("/book/call#booked", { timeout: 2000 });
    }).toPass();
    await expect(page.getByText("It's booked.")).toBeVisible();
    await page.goto(await linkFor(page, person));
    await page.getByRole("button", { name: "Cancel the booking" }).click();
    await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  });
});

test("staff see a request and accept it", async ({ page, person }) => {
  test.slow();
  await open(page, "/book/call");
  await expect(async () => {
    await choose(page);
    const starts = (await page.locator("[name=starts]:checked").getAttribute("value"))!;
    // With the hidden field filled in, it waits for a yes.
    const form = { starts, name: person.name, email: person.email, note: "A new roof", website: "x" };
    const answer = await page.request.post("/api/book/call", { form, headers: { accept: "application/json" } });
    expect(answer.status()).toBe(200);
  }).toPass();
  await linkFor(page, person);
  await open(page, "/sign-in?next=/bookings");
  await signIn(page, boss);
  const card = page.getByRole("article").filter({ hasText: person.email });
  await expect(card).toContainText("Answer by");
  await page.waitForLoadState("networkidle");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await card.getByRole("button", { name: "Accept" }).click();
  await expect(card).not.toContainText("Answer by");
  await linkFor(page, person, 2);
  await card.getByRole("button", { name: "Cancel" }).click();
  await card.getByRole("button", { name: "Really cancel?" }).click();
  await expect(card).toHaveCount(0);
});

test("staff close a time and open it again", async ({ page }) => {
  await open(page, "/sign-in?next=/bookings");
  await signIn(page, boss);
  await expect(page.getByRole("heading", { name: "Bookings", level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  // Far beyond what can be booked, so no other test wants it.
  const year = 2100 + Math.floor(Math.random() * 800);
  await page.getByLabel("From").fill(`${year}-05-03T00:00`);
  await page.getByLabel("Until").fill(`${year}-05-02T00:00`);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(alert(page)).toContainText("The end has to be after the beginning.");
  await page.getByLabel("Until").fill(`${year}-05-10T00:00`);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByLabel("From")).toHaveValue("");
  await expect(page.getByText("My calendar: ").first()).toBeVisible();
});
```
