import "server-only";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/user.server.ts";
import { today } from "./reservation.ts";
import { reservationsOf } from "./store.server.ts";

/** The reservations of the person who asks. It finds out by itself who that is, so no page can pass a wrong id. */
export async function myReservations() {
  const user = await signedIn();
  return reservationsOf(await getDb(), user.id, today());
}
