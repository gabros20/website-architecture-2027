import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { Expected } from "../../lib/expected.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { wake } from "../jobs/wake.server.ts";
import { isStaff } from "../staff/store.server.ts";
import { Move } from "./form.ts";
import { inbox, release, remove } from "./store.server.ts";

export const readInbox = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const db = await getDb();
    if (!(await isStaff(db, context.user.id))) throw notFound();
    return inbox(db, context.user.id);
  });

export const moveMessage = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Move)
  .handler(async ({ data, context }) => {
    const move = data.to === "mail" ? release : remove;
    if (!(await move(await getDb(), context.user.id, data.id))) throw new Expected("failed");
    wake();
  });
