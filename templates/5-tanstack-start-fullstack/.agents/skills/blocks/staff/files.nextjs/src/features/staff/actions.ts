"use server";

// What the pages of staff do on the server. In TanStack Start these are server functions with the same names.
import { Expected } from "../../lib/expected.ts";
import { getDb } from "../../server/db.server.ts";
import { change } from "../account/change.server.ts";
import { Restore, Suspend } from "./input.ts";
import { restore, suspend } from "./store.server.ts";

/** They may not, or a colleague was faster. The page comes again with the answer. */
const must = (done: boolean) => {
  if (!done) throw new Expected("changed");
};

export const suspendPerson = change(Suspend, async ({ id, reason }, user) =>
  must(await suspend(await getDb(), user.id, id, reason)),
);
export const restorePerson = change(Restore, async ({ id }, user) => must(await restore(await getDb(), user.id, id)));
