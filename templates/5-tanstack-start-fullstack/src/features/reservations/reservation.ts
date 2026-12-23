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

/** Reservations one person may have that are not over yet, so nobody can book the whole studio. */
export const MOST_AT_ONCE = 10;

export const NewReservation = z.object({
  toolId: z.string().check(z.minLength(1), z.maxLength(80)),
  from: z.iso.date("date").check(
    z.refine((day) => day >= today(), "past"),
    z.refine((day) => day <= addDays(today(), 365), "tooFar"),
  ),
  days: z.coerce.number("days").check(z.multipleOf(1, "wholeDays"), z.gte(1, "minDays"), z.lte(14, "maxDays")),
});
export type NewReservation = z.infer<typeof NewReservation>;
