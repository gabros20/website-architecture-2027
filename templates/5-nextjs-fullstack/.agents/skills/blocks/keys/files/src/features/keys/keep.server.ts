import { apiKeys } from "./tables.server.ts";

/** Those that are over. A month, so their person can see why the script stopped. */
export const oldKeys = { column: apiKeys.endsAt, days: 30 };
