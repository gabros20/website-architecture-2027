import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { Expected } from "../../lib/expected.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { wake } from "../jobs/wake.server.ts";
import { isStaff } from "../staff/store.server.ts";
import { Decision } from "./form.ts";
import { jobsInTrouble, letGo, tryAgain } from "./store.server.ts";

export const readStuck = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const db = await getDb();
    if (!(await isStaff(db, context.user.id))) throw notFound();
    return jobsInTrouble(db, context.user.id);
  });

export const decide = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Decision)
  .handler(async ({ data: { what, ...seen }, context }) => {
    const act = what === "again" ? tryAgain : letGo;
    if (!(await act(await getDb(), context.user.id, seen))) throw new Expected("changed");
    wake();
  });
