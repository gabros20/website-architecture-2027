import { createServerFn } from "@tanstack/react-start";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { listener } from "../../server/listen.server.ts";
import { models } from "../../server/models.server.ts";
import { speaker } from "../../server/speak.server.ts";
import { signedIn } from "../account/functions.ts";
import { opinionsOf } from "../feedback/store.server.ts";
import { deleteThread, listThreads, readTurns, stop } from "./store.server.ts";

const Id = z.uuid();

export const getThreads = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => listThreads(await getDb(), context.user.id));

/** A conversation, the models to choose from and whether a service listens or reads aloud. A number nobody used yet is a new conversation. */
export const getThread = createServerFn()
  .middleware([signedIn])
  .validator(Id)
  .handler(async ({ context, data }) => ({
    thread: await readTurns(await getDb(), context.user.id, data),
    opinions: await opinionsOf(await getDb(), context.user.id, data),
    voice: !!listener(),
    speech: !!speaker(),
    models: models().map(({ id, name }) => ({ id, name })),
  }));

export const stopAnswer = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Id)
  .handler(async ({ context, data }) => {
    await stop(await getDb(), context.user.id, data);
  });

export const removeThread = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Id)
  .handler(async ({ context, data }) => {
    await deleteThread(await getDb(), context.user.id, data);
  });
