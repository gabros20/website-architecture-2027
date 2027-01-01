"use server";

// What the page of the keys does on the server. In TanStack Start these are server functions with the same names.
import { Expected } from "../../lib/expected.ts";
import { getDb } from "../../server/db.server.ts";
import { change } from "../account/change.server.ts";
import { isFresh } from "../account/user.server.ts";
import { NewKey, OldKey } from "./input.ts";
import { createKey, deleteKey } from "./store.server.ts";

export const makeKey = change(NewKey, async (key, user) => {
  if (!(await isFresh())) throw new Expected("SESSION_EXPIRED");
  return createKey(await getDb(), user.id, key);
});
export const removeKey = change(OldKey, async ({ id }, user) => {
  if (!(await deleteKey(await getDb(), user.id, id))) throw new Expected("changed");
});
