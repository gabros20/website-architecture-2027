import type { Db } from "../../server/db.server.ts";
import { removeAllOf } from "./store.server.ts";

/** Their files are in another place, so they don't go with the account by themselves. */
export const removeUploads = (db: Db, userId: string) => removeAllOf(db, `user:${userId}`);
