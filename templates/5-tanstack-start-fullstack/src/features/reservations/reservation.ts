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

export const NewReservation = z.object({
  toolId: z.string().check(z.minLength(1)),
  from: z.iso.date("Pick the day you want to collect it.").check(
    z.refine((day) => day >= today(), "That day has passed. Pick today or later."),
    z.refine((day) => day <= addDays(today(), 365), "At most a year ahead."),
  ),
  days: z.coerce
    .number("Write a number of days.")
    .check(z.multipleOf(1, "Whole days only."), z.gte(1, "At least one day."), z.lte(14, "14 days at most.")),
});
export type NewReservation = z.infer<typeof NewReservation>;
