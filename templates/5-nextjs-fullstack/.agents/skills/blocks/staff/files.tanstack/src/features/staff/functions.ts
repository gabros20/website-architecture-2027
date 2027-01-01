import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { Expected } from "../../lib/expected.ts";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { Restore, Search, Suspend } from "./input.ts";
import { isStaff, people, PEOPLE, personPage, restore, suspend } from "./store.server.ts";

/** Only for what the menu shows. Every page and every query for staff asks again. */
export const amStaff = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => isStaff(await getDb(), context.user.id));

export const readPeople = createServerFn()
  .middleware([signedIn])
  .validator(Search)
  .handler(async ({ data: { q = "" }, context }) => {
    const db = await getDb();
    if (!(await isStaff(db, context.user.id))) throw notFound();
    const found = await people(db, context.user.id, q);
    return { people: found, q, isCut: found.length === PEOPLE };
  });

export const readPerson = createServerFn()
  .middleware([signedIn])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const person = await personPage(await getDb(), context.user.id, data.id);
    if (!person) throw notFound();
    return person;
  });

// False: they may not, or a colleague was faster. The page comes again with the answer.
export const closeAccount = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Suspend)
  .handler(async ({ data, context }) => {
    if (!(await suspend(await getDb(), context.user.id, data.id, data.reason))) throw new Expected("changed");
  });

export const openAccount = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Restore)
  .handler(async ({ data, context }) => {
    if (!(await restore(await getDb(), context.user.id, data.id))) throw new Expected("changed");
  });
