import type { Db } from "../../server/db.server.ts";
import { tools } from "./tables.server.ts";
import catalogue from "./tools.json" with { type: "json" };

/** The sample catalogue. Existing rows stay as they are, so this can run again safely. */
export const seed = (db: Db) => db.insert(tools).values(catalogue).onConflictDoNothing();
