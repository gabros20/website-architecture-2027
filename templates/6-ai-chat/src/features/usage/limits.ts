import type { Db } from "../../server/db.server.ts";
import { DOLLAR } from "./cost.ts";
import type { Limit } from "./store.server.ts";

/** What everybody together may spend on models. It is your safety net: it holds when somebody signs up a thousand times. */
const everybody: Limit = { key: "day:everybody", most: 50 * DOLLAR, hours: 24, shared: true };

/** What one person may spend, in dollars. */
const person = (userId: string, { hours, week }: { hours: number; week: number }): Limit[] => [
  { key: `hours:${userId}`, most: hours * DOLLAR, hours: 5 },
  { key: `week:${userId}`, most: week * DOLLAR, hours: 7 * 24 },
  everybody,
];

/** Change the numbers here and they count at once. It gets the database for the day when somebody can pay for more:
 * `bun run add access` puts a plan in, and credits for whoever has used everything up. */
export function limitsOf(db: Db, userId: string): Promise<Limit[]> {
  const dollars = { hours: 1, week: 5 };
  const limits = person(userId, dollars);
  return Promise.resolve(limits);
}
