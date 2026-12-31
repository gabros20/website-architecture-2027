import type { Db } from "../../server/db.server.ts";
import type { Job } from "../jobs/store.server.ts";
import { refresh, stop } from "./store.server.ts";

/** later(tx, "askStripe", { number }) */
export const askStripe = ({ data }: Job<{ number: string }>, db: Db) => refresh(db, data.number);
askStripe.again = true;

/** later(tx, "stopSelling", { number, refund }). Money goes back here, so only a person starts it again. */
export const stopSelling = ({ data }: Job<{ number: string; refund: boolean }>, db: Db) => stop(db, data);
