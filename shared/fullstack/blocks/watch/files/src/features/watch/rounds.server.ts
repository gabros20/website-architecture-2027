import * as all from "../../server/watches.ts";
import type { Round } from "../jobs/http.server.ts";
import { askWatches } from "./store.server.ts";

export const watch: Round = (db, tell) => askWatches(db, all, tell);
