// What every team needs: one budget, a few tasks at a time, answers that a program can read, and a second try. A team is
// an ordinary program. It decides with code who does what and what is good enough, and the agents do the rest.
import { Ended, stepId, type Client } from "../src/client.ts";
import { whatIsWrong } from "../src/lib/wrong.ts";
import type { z } from "../src/lib/zod.ts";

export interface Options {
  /** Everything this run does belongs to its name. The same name again goes on where it was, also after a crash. */
  name: string;
  /** All tasks together. The first run with this name decides. */
  dollars: number;
  /** How many tasks at the same time. */
  atOnce?: number;
}

export type Team = ReturnType<typeof team>;

/** Throw this when an answer is not good enough: the agent hears why and tries again. Every other error ends the step,
 * because a sandbox that is down is nothing an agent can mend. */
export class NotYet extends Error {}

/** What an answer has to be. It gives what the program goes on with, or throws NotYet. `id` is the task. */
export type Read<T> = (said: string, id: string) => T | Promise<T>;

export function team(client: Pick<Client, "run" | "tell">, { name, dollars, atOnce = 10 }: Options) {
  const place = places(atOnce);
  const group = { name, dollars };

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
    const tell = async (why: string, round: number) => client.tell(id, why, await stepId(id, String(round), why));
    let rested = false;
    // It has its place only while an agent works. What `read` does may ask other agents, and they need one too.
    const answer = (): Promise<string> =>
      place(() => client.run(agent, text, { id, group })).catch(async (error: unknown) => {
        // The model was away, or the task kept killing its server. Money that is gone and a person who said stop are no
        // reason to try again.
        const { state = "" } = error instanceof Ended ? error.task : {};
        if (rested || !["modelDown", "interrupted"].includes(state)) throw error;
        rested = true;
        await tell("Go on where you stopped.", 0);
        return answer();
      });
    await ready?.(id);
    for (let round = 1; ; round++) {
      const said = await answer();
      try {
        return await read(said, id);
      } catch (error) {
        if (!(error instanceof NotYet) || round > 2) throw error;
        await tell(`Not yet: ${error.message}`, round);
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
