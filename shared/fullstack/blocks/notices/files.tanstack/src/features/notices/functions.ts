import { createServerFn } from "@tanstack/react-start";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { Seen } from "./notice.ts";
import { markRead, noticesOf } from "./store.server.ts";

export const readNotices = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => noticesOf(await getDb(), context.user.id));

export const saveRead = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Seen)
  .handler(async ({ data, context }) => markRead(await getDb(), context.user.id, data.newest));
