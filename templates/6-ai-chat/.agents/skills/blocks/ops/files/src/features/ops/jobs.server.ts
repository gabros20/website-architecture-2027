import { shout } from "../../server/alarm.server.ts";
import type { Db } from "../../server/db.server.ts";
import { type Job, later } from "../jobs/store.server.ts";
import { askAgent, Incident } from "./handover.server.ts";

/** Minutes until a person hears of it, whatever the agent does: when nobody can reach it, and when it takes long. */
const [AWAY, LONG] = [10, 30];

/**
 * An alarm that an agent has. This app looks once a minute how far it is and tells a person in the end. So the promise
 * that somebody hears of it is kept here, and not by the agent, which may be what is broken.
 */
export async function incident(job: Job, db: Db) {
  const one = Incident.parse(job.data);
  const minutes = (Date.now() - one.since) / 60_000;
  let away = false;
  const report = await askAgent(one, job.signal).catch((error: unknown) => {
    console.error("OPS incident:", error);
    away = true;
    return null;
  });
  if (!report && minutes < (away ? AWAY : LONG)) {
    await later(db, "incident", one, { at: new Date(Date.now() + 60_000) });
    return;
  }
  if (!report)
    await shout(`${one.text}\nThe agent ${away ? "can't be reached" : `is still at it after ${LONG} minutes`}.`);
  else if (report.solved) await shout(`Solved: ${one.text}\n${report.words}`);
  else await shout(`${one.text}\nAn agent had a look and couldn't mend it.\n${report.words}`);
}
