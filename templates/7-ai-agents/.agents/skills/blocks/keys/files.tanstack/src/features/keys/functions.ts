import { createServerFn } from "@tanstack/react-start";
import { Expected } from "../../lib/expected.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { isFresh } from "../account/user.server.ts";
import { NewKey, OldKey } from "./input.ts";
import { createKey, deleteKey, keysOf } from "./store.server.ts";

export const readKeys = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => ({ keys: await keysOf(await getDb(), context.user.id), isFresh: await isFresh() }));

export const saveKey = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(NewKey)
  .handler(async ({ data, context }) => {
    if (!(await isFresh())) throw new Expected("SESSION_EXPIRED");
    return createKey(await getDb(), context.user.id, data);
  });

export const dropKey = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(OldKey)
  .handler(async ({ data, context }) => {
    if (!(await deleteKey(await getDb(), context.user.id, data.id))) throw new Expected("changed");
  });
