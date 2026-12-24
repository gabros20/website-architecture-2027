import { createServerFn } from "@tanstack/react-start";
import { Expected } from "../../lib/expected.ts";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { listArtifacts, readArtifact, removeArtifact } from "./store.server.ts";

export const getArtifacts = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => listArtifacts(await getDb(), context.user.id));

export const getArtifact = createServerFn()
  .middleware([signedIn])
  .validator(z.object({ id: z.uuid(), version: z.optional(z.int().check(z.gte(1), z.lte(1_000_000))) }))
  .handler(async ({ context, data: { id, version } }) => {
    const found = await readArtifact(await getDb(), context.user.id, id, version);
    if (!found) throw new Expected("noArtifact");
    return found;
  });

export const deleteArtifact = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.uuid())
  .handler(async ({ context, data }) => {
    await removeArtifact(await getDb(), context.user.id, data);
  });
