import { createServerFn } from "@tanstack/react-start";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { mailWorks } from "../../server/mail.server.ts";
import { models } from "../../server/models.server.ts";
import { locales } from "../../words/locales.ts";
import { signedIn } from "../account/functions.ts";
import * as store from "./store.server.ts";
import { Task } from "./task.ts";
import { Plan, Zone } from "./when.ts";

export const getSchedules = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => ({
    schedules: await store.listSchedules(await getDb(), context.user.id),
    mailWorks: mailWorks(),
  }));

/** With an id it changes that one, or switches a proposal on. */
export const saveSchedule = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ id: z.optional(z.uuid()), ...Task.shape, ...Plan.shape, zone: Zone, locale: z.enum(locales) }))
  .handler(async ({ context, data: { id, ...wish } }) => {
    await store.saveSchedule(await getDb(), context.user.id, wish, models()[0]!.id, id);
  });

const change = { pause: store.pause, resume: store.resume, delete: store.deleteSchedule };

export const changeSchedule = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ id: z.uuid(), to: z.enum(["pause", "resume", "delete"]) }))
  .handler(async ({ context, data }) => {
    await change[data.to](await getDb(), context.user.id, data.id);
  });
