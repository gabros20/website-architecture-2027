import { getRequest } from "@tanstack/react-start/server";
import { getDb } from "../../server/db.server.ts";
import * as work from "../../server/jobs.ts";
import { runJobs } from "./store.server.ts";

const run = async () => runJobs(await getDb(), work);

/** Starts what is due, and the visitor doesn't wait for it. Call it after the change is saved, never inside its
 * transaction. What it doesn't finish, the clock does. */
export function wake() {
  const running = run().catch((error: unknown) => console.error(error));
  (getRequest() as { waitUntil?: (work: Promise<unknown>) => void }).waitUntil?.(running);
}
