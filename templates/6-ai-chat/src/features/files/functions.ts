import { createServerFn } from "@tanstack/react-start";
import { Expected } from "../../lib/expected.ts";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { getRequest } from "@tanstack/react-start/server";
import { signedIn } from "../account/functions.ts";
import { readLater } from "./add.server.ts";
import { addLink } from "./links.server.ts";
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

/** Reads a page of the internet and keeps its text. */
export const saveLink = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ id: z.uuid(), address: z.url({ protocol: /^https?$/ }).check(z.maxLength(2_000)) }))
  .handler(async ({ context, data }) => {
    const db = await getDb();
    await addLink(db, context.user.id, data);
    readLater(db, context.user.id, getRequest());
  });

export const deleteFile = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.uuid())
  .handler(async ({ context, data }) => {
    await removeFile(await getDb(), context.user.id, data);
  });
