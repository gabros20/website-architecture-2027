"use server";

import { z } from "../../lib/zod.ts";
import { Expected } from "../../lib/expected.ts";
import { getDb } from "../../server/db.server.ts";
import { change } from "../account/change.server.ts";
import { NewReservation } from "./reservation.ts";
import { cancel, reserve } from "./store.server.ts";

export const makeReservation = change(NewReservation, async (wanted, user) => {
  await reserve(await getDb(), user.id, wanted);
});

export const cancelReservation = change(z.object({ id: z.uuid() }), async ({ id }, user) => {
  if (!(await cancel(await getDb(), user.id, id))) throw new Expected("gone");
});
