// What ends at once when somebody may not act any more. Every features/<name>/halts.server.ts has a line here, and each of
// its exports is a Halt. What asks `mayAct` before each step ends by itself and needs none: this is for work that runs
// somewhere else, where nobody asks us.
import type { Db } from "./db.server.ts";

/** Runs in the transaction that stops somebody, so write down what has to happen and let a job do it. */
export type Halt = (db: Db, userId: string) => Promise<void>;
