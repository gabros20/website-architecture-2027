import { and, inArray, isNotNull, isNull, notInArray, or, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import * as all from "../../server/jobs.ts";
import { faults } from "../faults/tables.server.ts";
import type { Work } from "../jobs/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";

/** The kinds of jobs that say `again = true`. */
const harmless = Object.entries(all as Work).flatMap(([kind, { again }]) => (again ? [kind] : []));

/**
 * Something that an agent may do in here without asking anybody. So it does no harm, also when it is done twice or for
 * the wrong reason: it deletes nothing of a person, sends nothing new, and can't be told whom or what. Everything else is for people.
 */
export interface Repair {
  /** When it helps. The agent chooses by this line. */
  about: string;
  /** Gives a sentence about what it did, without anything that a visitor wrote. */
  run: (db: Db) => Promise<string>;
}

export const retryJobs: Repair = {
  about:
    "Tries jobs that failed again now, and those that were given up for three more days. Leaves out those that only a person may start again, such as money, and names them. Helps when the reason is gone, such as a service that was down for a while. Doesn't help while a key or a setting is wrong.",
  async run(db) {
    const some = await db
      .update(jobs)
      .set({ runAt: sql`now()`, until: sql`greatest(${jobs.until}, now() + interval '3 days')` })
      .where(and(or(isNotNull(jobs.error), isNull(jobs.runAt)), inArray(jobs.kind, harmless)))
      .returning({ id: jobs.id });
    const others = await db
      .selectDistinct({ kind: jobs.kind })
      .from(jobs)
      .where(and(or(isNotNull(jobs.error), isNull(jobs.runAt)), notInArray(jobs.kind, harmless)));
    const said = `${some.length} ${some.length === 1 ? "job is" : "jobs are"} being tried again.`;
    return others.length ? `${said} For a person: ${others.map(({ kind }) => kind).join(", ")}.` : said;
  },
};

export const forgetFaults: Repair = {
  about:
    "Forgets the list of errors in the app, so that whatever still happens is told as new. Helps after a release that mends them. It mends nothing by itself.",
  async run(db) {
    const some = await db.delete(faults).returning({ key: faults.key });
    return `${some.length} ${some.length === 1 ? "kind of error is" : "kinds of errors are"} forgotten.`;
  },
};
