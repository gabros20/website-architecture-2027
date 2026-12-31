import type { Round } from "../jobs/http.server.ts";
import { clearUploads } from "./store.server.ts";

export const uploads: Round = (db) => clearUploads(db);
