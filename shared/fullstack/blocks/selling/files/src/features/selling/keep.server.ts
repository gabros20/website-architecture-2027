import { sql } from "drizzle-orm";
import { webhooks } from "../webhooks/tables.server.ts";
import { withdrawals } from "./tables.server.ts";

/** Stripe can show its events for 30 days. After that none of them comes again. What others sent isn't ours. */
export const oldEvents = { column: webhooks.createdAt, days: 40, only: sql`starts_with(${webhooks.id}, 'stripe:')` };
/** Three years, to show who withdrew and when. There is a name and an address in it, so your privacy notice has to say
 * the same. */
export const oldWithdrawals = { column: withdrawals.createdAt, days: 3 * 365 };
