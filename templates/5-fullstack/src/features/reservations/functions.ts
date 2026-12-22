import { createServerFn } from "@tanstack/react-start";
import { z } from "../../lib/zod.ts";
import { Expected } from "../../lib/expected.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { NewReservation, today } from "./reservation.ts";
import { cancel, reservationsOf, reserve } from "./store.server.ts";

export const makeReservation = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(NewReservation)
  .handler(async ({ data, context }) => {
    if (!(await reserve(await getDb(), context.user.id, data)))
      throw new Expected("One of these days is taken. Pick others.");
  });

export const myReservations = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => reservationsOf(await getDb(), context.user.id, today()));

export const cancelReservation = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ id: z.uuid() }))
  .handler(async ({ data, context }) => {
    if (!(await cancel(await getDb(), context.user.id, data.id)))
      throw new Expected("This reservation is gone already.");
  });
