// Who may not act right now, for example because they were suspended. Every features/<name>/stops.server.ts has a line
// here, and each of its exports is a Stop.
import type { Db } from "./db.server.ts";

/** True when this person has to stop. */
export type Stop = (db: Db, userId: string) => Promise<boolean>;
