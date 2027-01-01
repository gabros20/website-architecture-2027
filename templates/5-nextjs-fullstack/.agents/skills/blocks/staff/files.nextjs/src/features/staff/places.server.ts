import "server-only";
import { getDb } from "../../server/db.server.ts";
import type { Words } from "../../words/index.ts";
import { places } from "./places.ts";
import { isStaff } from "./store.server.ts";

/** Where somebody may go as one of the staff. */
export const placesFor = async (userId: string, words: Words) =>
  (await isStaff(await getDb(), userId)) ? places(words) : [];
