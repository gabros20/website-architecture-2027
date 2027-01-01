import { notices } from "./tables.server.ts";

/** Nobody reads a notice from last season. */
export const oldNotices = { column: notices.createdAt, days: 90 };
