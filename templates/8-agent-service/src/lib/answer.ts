import { whatIsWrong } from "./wrong.ts";
import type { z } from "./zod.ts";

/** Throw this when an answer is not good enough: the agent hears why and tries again. Every other error ends the step,
 * because a sandbox that is down is nothing an agent can mend. */
export class NotYet extends Error {}

/** What an answer has to be. It gives what the program goes on with, or throws NotYet. `id` is the task. `left` says how
 * many more tries there are. With none left it takes what it can use. */
export type Read<T> = (said: string, id: string, left: number) => T | Promise<T>;

/** How often an answer goes back. */
export const AGAIN = 2;
/** The model was away, or the task kept killing its server: worth one more try. A person who said stop and a model that
 * refuses are no reason to try again. */
export const RETRY = ["modelDown", "interrupted"];
/** Its answer may have broken off in the middle, and only the newest one counts. */
export const GO_ON =
  "You were interrupted. Go on where you stopped, and then give your whole answer, not only the rest of it.";

/** The JSON in an answer: in the first fence, or from the first bracket to the last. One pattern for all of it would
 * search to the end again from every bracket, and an answer full of them would stop the server. */
function inside(said: string) {
  const fence = /```(?:json)?[^\S\n]*\n/.exec(said);
  const from = fence ? fence.index + fence[0].length : 0;
  const end = fence ? said.indexOf("```", from) : -1;
  if (end >= 0) return said.slice(from, end);
  const [first, last] = [said.search(/[[{]/), Math.max(said.lastIndexOf("]"), said.lastIndexOf("}"))];
  return first >= 0 && last > first ? said.slice(first, last + 1) : said;
}

/** Reads JSON out of an answer, also when there are words or a fence around it. */
export const json =
  <T>(read: (value: unknown) => T): Read<T> =>
  (said) => {
    let value: unknown;
    try {
      value = JSON.parse(inside(said));
    } catch {
      throw new NotYet("I need JSON and nothing else");
    }
    return read(value);
  };

/** The same, checked with a schema. */
export const as = <S extends z.ZodMiniType>(schema: S) =>
  json((value): z.output<S> => {
    const read = schema.safeParse(value);
    if (read.success) return read.data;
    throw new NotYet(whatIsWrong(read.error));
  });
