import { jobs } from "./tables.server.ts";

/** Those that nobody tries any more. You have a month to look at them. */
export const oldJobs = { column: jobs.until, days: 30 };
