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
