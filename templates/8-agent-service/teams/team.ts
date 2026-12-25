// What every team needs: one budget, a few tasks at a time, answers that a program can read, and a second try. A team is
// an ordinary program. It decides with code who does what and what is good enough, and the agents do the rest.
import { Ended, Refusal, stepId, type Client, type Task } from "../src/client.ts";
import { whatIsWrong } from "../src/lib/wrong.ts";
import type { z } from "../src/lib/zod.ts";

export interface Options {
  /** Everything this run does belongs to its name. The same name again goes on where it was, also after a crash. */
  name: string;
  /** All tasks together. Started again with more, it goes on with more. */
  dollars: number;
  /** How many tasks at the same time. */
  atOnce?: number;
  /** What a task said last when its money was gone counts too, if `read` takes it. Say so only when `read` can tell a
   * whole answer from half of one. */
  lastWords?: boolean;
}

export type Team = ReturnType<typeof team>;

/** Throw this when an answer is not good enough: the agent hears why and tries again. Every other error ends the step,
 * because a sandbox that is down is nothing an agent can mend. */
export class NotYet extends Error {}

/** What an answer has to be. It gives what the program goes on with, or throws NotYet. `id` is the task. `left` says how
 * many more tries there are. With none left it takes what it can use. */
export type Read<T> = (said: string, id: string, left: number) => T | Promise<T>;

/** What a program started with this name has cost so far, in dollars. */
export async function spent(client: Pick<Client, "tasks">, group: string) {
  let sum = 0;
  for (let before: string | undefined; ;) {
    const some = await client.tasks({ group, ...(before && { before }) });
    // What a helper cost is part of what the one above it cost.
    for (const task of some) if (!task.parent) sum += task.dollars.spent;
    before = some.at(-1)?.id;
    if (some.length < 100) return sum;
  }
}

/** How often an answer goes back. */
const AGAIN = 2;
const RETRY = ["modelDown", "interrupted"];
/** Its answer may have broken off in the middle, and only the newest one counts. */
const GO_ON =
  "You were interrupted. Go on where you stopped, and then give your whole answer, not only the rest of it.";

export function team(client: Pick<Client, "run" | "tell">, { name, dollars, atOnce = 10, lastWords = false }: Options) {
  const place = places(atOnce);
  const group = { name, dollars };
  const began = Date.now();

  /**
   * One task. Its id is made of the name of the run, the agent and the words, so the same step is never done twice, and
   * after a change in the program only the steps with other words are new.
   *
   * With `read`, an answer that is not good enough goes back with the reason, twice at most. `ready` runs before the
   * task begins, and once more after a crash: it can put something into the sandbox of the task.
   */
  function ask(agent: string, text: string): Promise<string>;
  function ask<T>(agent: string, text: string, read: Read<T>, ready?: (id: string) => Promise<void>): Promise<T>;
  async function ask(
    agent: string,
    text: string,
    read: Read<unknown> = (said) => said,
    ready?: (id: string) => Promise<void>,
  ) {
    const id = await stepId(name, agent, text);
    /** The number of the round is the name of the message. So a program that was started again finds out here what it has
     * sent before: the service takes no second one with other words. */
    const tell = async (why: string, round: number) =>
      client.tell(id, why, await stepId(id, "again", String(round))).catch((error: unknown) => {
        if (!(error instanceof Refusal && error.code === "other")) throw error;
      });
    let rested = false;
    /** The model was away, or the task kept killing its server: one more try. When this program was started again, a
     * task that ended before gets one too, also when its money was gone: there may be some again. A person who said
     * stop and a model that refuses are no reason to try again. */
    const goesOn = (task: Partial<Task>) => {
      if (rested || !task.state) return false;
      const before = Date.parse(task.updatedAt ?? "") < began;
      return RETRY.includes(task.state) || (before && task.state === "limit");
    };
    // It has its place only while an agent works. What `read` does may ask other agents, and they need one too.
    let over: Ended | undefined;
    const answer = (): Promise<string> =>
      place(() => client.run(agent, text, { id, group })).catch(async (error: unknown) => {
        const task: Partial<Task> = error instanceof Ended ? error.task : {};
        if (!goesOn(task)) {
          if (!lastWords || task.state !== "limit" || !task.result) throw error;
          over = error as Ended;
          return task.result;
        }
        rested = true;
        // The time makes it a new message after each end, and still the same one when two programs send it.
        await client.tell(id, GO_ON, await stepId(id, GO_ON, task.updatedAt ?? ""));
        return answer();
      });
    await ready?.(id);
    for (let left = AGAIN; ; left--) {
      const said = await answer();
      try {
        return await read(said, id, over ? 0 : left);
      } catch (error) {
        // There is no money for another try, and that is what went wrong.
        if (over && error instanceof NotYet) throw over;
        if (!(error instanceof NotYet) || !left) throw error;
        await tell(`Not yet: ${error.message}`, AGAIN - left);
      }
    }
  }
  return { ask };
}

/** Lets so many go in at a time. The others wait in line. */
function places(most: number) {
  let free = most;
  const line: (() => void)[] = [];
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (free > 0) free--;
    else await new Promise<void>((go) => line.push(go));
    try {
      return await work();
    } finally {
      const next = line.shift();
      if (next) next();
      else free++;
    }
  };
}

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
