"use server";

import { z } from "../../lib/zod.ts";
import { change } from "../../lib/change.server.ts";
import { Expected } from "../../lib/expected.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/user.server.ts";
import { NewReservation } from "./reservation.ts";
import { cancel, reserve } from "./store.server.ts";

// Every action is a public address: anyone can call it with anything, so each one checks its input again.

export async function makeReservation(input: NewReservation) {
  return change(async () => {
    const user = await signedIn();
    const wanted = NewReservation.parse(input);
    if (!(await reserve(await getDb(), user.id, wanted)))
      throw new Expected("One of these days is taken. Pick others.");
  });
}

const Cancellation = z.object({ id: z.uuid() });

export async function cancelReservation(input: { id: string }) {
  return change(async () => {
    const user = await signedIn();
    const { id } = Cancellation.parse(input);
    if (!(await cancel(await getDb(), user.id, id))) throw new Expected("This reservation is gone already.");
  });
}
