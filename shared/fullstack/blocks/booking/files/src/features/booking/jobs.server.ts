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
