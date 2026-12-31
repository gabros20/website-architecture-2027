import { messages } from "./tables.server.ts";

/** Each message says itself how long it stays, see store.server.ts. */
export const oldMessages = { column: messages.until, days: 0 };
