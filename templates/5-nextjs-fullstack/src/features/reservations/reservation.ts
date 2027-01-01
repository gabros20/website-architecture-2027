import { z } from "../../lib/zod.ts";

/** Days are counted where the library is, not where the server or the visitor is. */
const ZONE = "Europe/Berlin";
export const today = () => new Date().toLocaleDateString("sv", { timeZone: ZONE });

export function addDays(day: string, count: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** Every day of a loan: ("2027-02-27", 3) → 27 and 28 February, 1 March. */
export const daysOf = (from: string, days: number) => Array.from({ length: days }, (_, i) => addDays(from, i));

/** What stands in the way of deleting an account: the last day of a machine that is out, and how many are ahead. */
export function beforeLeaving(booked: { from: string; days: number; out: boolean }[]) {
  const out = booked.filter((one) => one.out).map(({ from, days }) => addDays(from, days - 1));
  return { until: out.toSorted().at(-1), ahead: booked.length - out.length };
}

/** Reservations one person may have that are not over yet, so nobody can book the whole studio. */
export const MOST_AT_ONCE = 10;

/** What the person fills in. */
export const When = z.object({
  from: z.iso.date("date").check(
    z.refine((day) => day >= today(), "past"),
    z.refine((day) => day <= addDays(today(), 365), "tooFar"),
  ),
  days: z.coerce.number("days").check(z.multipleOf(1, "wholeDays"), z.gte(1, "minDays"), z.lte(14, "maxDays")),
});
export const NewReservation = z.extend(When, { toolId: z.string().check(z.minLength(1), z.maxLength(80)) });
export type NewReservation = z.infer<typeof NewReservation>;
