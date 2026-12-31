import "server-only";
import { after } from "next/server";
import { getDb } from "../../server/db.server.ts";
import * as work from "../../server/jobs.ts";
import { runJobs } from "./store.server.ts";

/** Starts what is due, and the visitor doesn't wait for it. Call it after the change is saved, never inside its
 * transaction. What it doesn't finish, the clock does. */
export const wake = () => after(async () => runJobs(await getDb(), work));
