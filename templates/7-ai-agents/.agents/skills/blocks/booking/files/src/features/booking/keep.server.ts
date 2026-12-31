import { bookings, closings } from "./tables.server.ts";

export const oldClosings = { column: closings.ends, days: 30 };
/** A year after somebody was here, nobody knows them any more. Your privacy notice has to say the same. */
export const oldBookings = { column: bookings.ends, days: 365 };
