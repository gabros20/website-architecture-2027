import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { DOLLAR } from "./cost.ts";
import type { Limit } from "./store.server.ts";

/** Everybody together. This one always holds, whatever a task or a caller may spend. */
const everybody = (): Limit => ({
  key: "day:everybody",
  most: env().DOLLARS_A_DAY * DOLLAR,
  hours: 24,
  shared: true,
});
/** For a call without limits of its own. */
export const limitsOf = (_db: Db, _owner: string): Promise<Limit[]> => Promise.resolve([everybody()]);

/** The day of one caller, and of everybody. */
export const limitsOfCaller = ({ name, dollars }: { name: string; dollars: number }): Limit[] => [
  { key: `day:${name}`, most: dollars * DOLLAR, hours: 24, shared: true },
  everybody(),
];

interface Money {
  id: string;
  owner: string;
  most: number;
  /** The tasks that this one works for. */
  above: { id: string; most: number; isFlow: boolean }[];
  group: { name: string; most: number; hours: number | null } | null;
  caller: { name: string; dollars: number };
}

/** Helpers may spend so much of the money of whoever asked them. The rest is for making something of their results,
 * which costs a flow nothing. */
const HELPERS = 0.85;

/** What one task counts against. All of them have to have room before a model is called. */
export const limitsOfTask = ({ id, owner, most, above, group, caller }: Money): Limit[] => [
  { key: `task:${id}`, most },
  ...above.map((task) => ({ key: `task:${task.id}`, most: task.isFlow ? task.most : Math.round(task.most * HELPERS) })),
  ...(group
    ? [{ key: groupKey(owner, group.name), most: group.most, ...(group.hours && { hours: group.hours }) }]
    : []),
  ...limitsOfCaller(caller),
];

/** Both may have a colon in them, and "a:b" with "c" is not "a" with "b:c". No name has a %. */
export const groupKey = (owner: string, group: string) => `group:${owner.replaceAll(":", "%3A")}:${group}`;
