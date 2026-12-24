import { DOLLAR } from "./cost.ts";
import type { Limit } from "./store.server.ts";

/** What one person, and everybody together, may spend on models. The last one is your safety net: it holds when
 * somebody signs up a thousand times. Change the numbers here and they count at once. */
export const limitsOf = (userId: string): Limit[] => [
  { key: `hours:${userId}`, most: 1 * DOLLAR, hours: 5 },
  { key: `week:${userId}`, most: 5 * DOLLAR, hours: 7 * 24 },
  { key: "day:everybody", most: 50 * DOLLAR, hours: 24, shared: true },
];
