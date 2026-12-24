import { createServerFn } from "@tanstack/react-start";
import { Expected } from "../../lib/expected.ts";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { listFiles, readFrom, removeFile } from "./store.server.ts";

export const getFiles = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => listFiles(await getDb(), context.user.id));

const Place = z.object({ id: z.uuid(), from: z.int().check(z.gte(0), z.lte(1_000_000)) });

/** Some passages of a file, as the model saw them. */
export const getFile = createServerFn()
  .middleware([signedIn])
  .validator(Place)
  .handler(async ({ context, data }) => {
    const file = await readFrom(await getDb(), context.user.id, data.id, data.from, 20);
    if (!file) throw new Expected("noFile");
    return file;
  });

export const deleteFile = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.uuid())
  .handler(async ({ context, data }) => {
    await removeFile(await getDb(), context.user.id, data);
  });
