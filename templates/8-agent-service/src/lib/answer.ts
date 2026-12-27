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

/** Reads JSON out of an answer, also when there are words or a fence around it. */
export const json =
  <T>(read: (value: unknown) => T): Read<T> =>
  (said) => {
    const text = /```(?:json)?\s*\n(.*?)```/s.exec(said)?.[1] ?? /[[{].*[\]}]/s.exec(said)?.[0] ?? said;
    let value: unknown;
    try {
      value = JSON.parse(text);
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
