// The page shows the code that runs, read from the files at build time. It cannot be out of date.
import "server-only";
import read from "../reservations/read.server.ts?raw";
import actions from "../reservations/actions.ts?raw";
import store from "../reservations/store.server.ts?raw";
import schema from "../reservations/tables.server.ts?raw";

/** One block of a file: from the line that starts with `from` to the next empty line. */
function block(file: string, from: string): string {
  const start = file.indexOf(from);
  if (start < 0) throw new Error(`The page quotes "${from}", which is no longer in the file`);
  const end = file.indexOf("\n\n", start);
  return file.slice(start, end < 0 ? undefined : end).trimEnd();
}

export const code = {
  read: block(read, "export async function myReservations"),
  call: block(actions, "export const makeReservation"),
  store: block(store, "export function reserve("),
  key: block(schema, "export const bookedDays"),
};
