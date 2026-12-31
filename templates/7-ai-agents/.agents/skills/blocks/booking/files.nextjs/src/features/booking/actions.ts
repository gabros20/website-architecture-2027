"use server";

import { getDb } from "../../server/db.server.ts";
import { change } from "../account/change.server.ts";
import { wake } from "../jobs/wake.server.ts";
import { Decide } from "./booking.ts";
import { decide } from "./store.server.ts";

export const decideBooking = change(Decide, async (to, user) => {
  await decide(await getDb(), user.id, to);
  wake();
});
