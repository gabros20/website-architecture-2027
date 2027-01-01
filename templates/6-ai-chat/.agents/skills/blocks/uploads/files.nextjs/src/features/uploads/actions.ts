"use server";

// What the page of the files does on the server. In TanStack Start these are server functions with the same names.
import { Expected } from "../../lib/expected.ts";
import { getDb } from "../../server/db.server.ts";
import { change } from "../account/change.server.ts";
import { Sent, Upload } from "./input.ts";
import { begin, confirm, remove } from "./store.server.ts";

// Nothing on the page is different yet.
export const startUpload = change(Upload, async (file, user) => begin(await getDb(), `user:${user.id}`, file), {
  leaves: true,
});
export const keepUpload = change(Sent, async ({ id }, user) => {
  if (!(await confirm(await getDb(), `user:${user.id}`, id))) throw new Expected("uploadLost");
});
export const dropUpload = change(Sent, async ({ id }, user) => {
  if (!(await remove(await getDb(), `user:${user.id}`, id))) throw new Expected("changed");
});
