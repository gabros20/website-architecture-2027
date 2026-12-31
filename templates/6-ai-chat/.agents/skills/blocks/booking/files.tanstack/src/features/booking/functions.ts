import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { wake } from "../jobs/wake.server.ts";
import { isStaff } from "../staff/store.server.ts";
import { Decide } from "./booking.ts";
import { isOffer, offerOf } from "./offers.ts";
import { asGuest, decide, plan } from "./store.server.ts";
import { freeTimes } from "./times.server.ts";

/** For everybody. */
export const readTimes = createServerFn()
  .validator(z.object({ offer: z.string() }))
  .handler(async ({ data }) => {
    if (!isOffer(data.offer)) throw notFound();
    const offer = offerOf(data.offer);
    return { offer: data.offer, zone: offer.zone, times: await freeTimes(await getDb(), offer) };
  });

/** For whoever has the link. */
export const readBooking = createServerFn()
  .validator(z.object({ key: z.string() }))
  .handler(async ({ data }) => {
    const booking = await asGuest(await getDb(), data.key);
    if (!booking) throw notFound();
    return booking;
  });

export const readPlan = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const db = await getDb();
    if (!(await isStaff(db, context.user.id))) throw notFound();
    return plan(db, context.user.id);
  });

export const decideBooking = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Decide)
  .handler(async ({ data, context }) => {
    await decide(await getDb(), context.user.id, data);
    wake();
  });
