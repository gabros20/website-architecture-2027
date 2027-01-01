"use server";

// What the page of the notices does on the server. In TanStack Start this is a server function with the same name.
import { getDb } from "../../server/db.server.ts";
import { change } from "../account/change.server.ts";
import { Seen } from "./notice.ts";
import { markRead } from "./store.server.ts";

export const haveRead = change(Seen, async ({ newest }, user) => markRead(await getDb(), user.id, newest));
