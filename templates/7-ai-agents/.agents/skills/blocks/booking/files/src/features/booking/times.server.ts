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
