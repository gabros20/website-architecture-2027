// What every team needs: one budget, a few tasks at a time, answers that a program can read, and a second try. A team is
// an ordinary program. It decides with code who does what and what is good enough, and the agents do the rest.
import { Ended, stepId, type Client } from "../src/client.ts";

export interface Options {
  /** Everything this run does belongs to its name. The same name again goes on where it was, also after a crash. */
  name: string;
  /** All tasks together. The first run with this name decides. */
  dollars: number;
  /** How many tasks at the same time. */
  atOnce?: number;
}

export type Team = ReturnType<typeof team>;

/** What an answer has to be. It gives what the program goes on with, or throws the reason why it is not good enough. */
export type Read<T> = (said: string) => T | Promise<T>;

export function team(client: Pick<Client, "run" | "tell">, { name, dollars, atOnce = 10 }: Options) {
  const place = places(atOnce);
  const group = { name, dollars };

  /**
   * One task. Its id is made of the name of the run, the agent and the words, so the same step is never done twice, and
   * after a change in the program only the steps with other words are new.
   *
   * With `read`, an answer that is not good enough goes back with the reason, twice at most.
   */
  function ask(agent: string, text: string): Promise<string>;
  function ask<T>(agent: string, text: string, read: Read<T>): Promise<T>;
  function ask(agent: string, text: string, read: Read<unknown> = (said) => said) {
    return place(async () => {
      for (let attempt = 1; ; attempt++) {
        const id = await stepId(name, agent, text, String(attempt));
        const wait = () => client.run(agent, text, { id, group });
        try {
          let said = await wait();
          for (let again = 1; ; again++) {
            try {
              return await read(said);
            } catch (error) {
              if (again > 2) throw error;
              const why = error instanceof Error ? error.message : String(error);
              await client.tell(id, `Not yet: ${why}`, await stepId(id, String(again), why));
              said = await wait();
            }
          }
        } catch (error) {
          // The model was away, or the task kept killing its server. Money that is gone and a person who said stop are
          // no reason to try again.
          const { state = "" } = error instanceof Ended ? error.task : {};
          if (attempt === 2 || !["modelDown", "interrupted"].includes(state)) throw error;
        }
      }
    });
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
      throw new Error("I need JSON and nothing else");
    }
    return read(value);
  };
