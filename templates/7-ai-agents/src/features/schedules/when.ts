import { z } from "../../lib/zod.ts";
import { clockIn, isZone } from "../chat/now.ts";

export const Repeat = z.enum(["once", "day", "weekdays", "week", "month"]);
export type Repeat = z.infer<typeof Repeat>;

const isDay = (text: string) => !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().startsWith(text);

/** Like in a calendar: it begins on a day, and the day says the rest. "week" from a Friday on is every Friday, "month"
 * from the 31st on is the last day of a month that is shorter. */
export const Plan = z.object({
  start: z.string().check(z.regex(/^20\d\d-\d\d-\d\d$/, "scheduleDay"), z.refine(isDay, "scheduleDay")),
  time: z.string().check(z.regex(/^([01]\d|2[0-3]):[0-5]\d$/, "scheduleDay")),
  repeat: Repeat,
});
export const Zone = z.string().check(z.maxLength(100), z.refine(isZone));
export type Plan = z.infer<typeof Plan> & { zone: string };

const DAY = 86_400_000;

/** The next time after this moment, or null when there is none. */
export function nextTime({ start, time, repeat, zone }: Plan, after = new Date()): Date | null {
  const first = Date.parse(start);
  // The day before, because the clocks there can be behind.
  let day = Math.max(first, Date.parse(clockIn(zone, after).date) - DAY);
  // A month and a day is the longest there can be between two of them.
  for (const last = day + 33 * DAY; day <= last; day += DAY) {
    if (!falls(new Date(day), new Date(first), repeat)) continue;
    const at = momentOf(day, time, zone);
    if (at > after) return at;
  }
  return null;
}

function falls(day: Date, first: Date, repeat: Repeat) {
  if (repeat === "once") return day.getTime() === first.getTime();
  if (repeat === "weekdays") return day.getUTCDay() % 6 !== 0;
  if (repeat === "week") return day.getUTCDay() === first.getUTCDay();
  if (repeat === "day") return true;
  const last = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate();
  return day.getUTCDate() === Math.min(first.getUTCDate(), last);
}

/** When a clock on a wall there shows this. In the night when the clocks go forward it may be an hour later. */
function momentOf(day: number, time: string, zone: string) {
  const [hours, minutes] = time.split(":").map(Number);
  const wall = day + (hours! * 60 + minutes!) * 60_000;
  const ahead = (at: number) => {
    const there = clockIn(zone, new Date(at));
    return Date.parse(`${there.date}T${there.time}:00Z`) - at;
  };
  return new Date(wall - ahead(wall - ahead(wall)));
}
