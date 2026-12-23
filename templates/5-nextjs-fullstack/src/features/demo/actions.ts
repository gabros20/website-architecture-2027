"use server";

import { getDb } from "../../server/db.server.ts";
import { runRace } from "./race.server.ts";

let running: ReturnType<typeof runRace> | undefined;

/** Anyone can press the button, so everybody who presses it during a run gets the result of that run. */
export async function race() {
  running ??= getDb()
    .then((db) => runRace(db, 50))
    .finally(() => setTimeout(() => (running = undefined), 1000));
  return running;
}
