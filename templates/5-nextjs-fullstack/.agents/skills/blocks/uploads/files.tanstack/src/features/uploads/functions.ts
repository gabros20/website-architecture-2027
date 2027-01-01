import { createServerFn } from "@tanstack/react-start";
import { Expected } from "../../lib/expected.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { Sent, Upload } from "./input.ts";
import { begin, confirm, remove, uploadsOf } from "./store.server.ts";

export const readUploads = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => uploadsOf(await getDb(), `user:${context.user.id}`));

export const saveStart = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Upload)
  .handler(async ({ data, context }) => begin(await getDb(), `user:${context.user.id}`, data));

export const saveUpload = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Sent)
  .handler(async ({ data, context }) => {
    if (!(await confirm(await getDb(), `user:${context.user.id}`, data.id))) throw new Expected("uploadLost");
  });

export const removeUpload = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Sent)
  .handler(async ({ data, context }) => {
    if (!(await remove(await getDb(), `user:${context.user.id}`, data.id))) throw new Expected("changed");
  });
