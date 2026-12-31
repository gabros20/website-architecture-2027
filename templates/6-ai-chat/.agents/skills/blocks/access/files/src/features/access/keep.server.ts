import { sql } from "drizzle-orm";
import { credits, spent, taken } from "./tables.server.ts";

/** Which click took how many. It stays while its credits can still go back, such as a seat in a team after a year. */
export const oldSpent = {
  column: spent.createdAt,
  days: 90,
  only: sql`not exists (select 1 from ${taken} join ${credits} on ${credits.source} = ${taken.source}
    where ${taken.id} = ${spent.id} and ${credits.kind} = ${spent.kind}
    and (${credits.ends} is null or ${credits.ends} > now() - interval '90 days'))`,
};
