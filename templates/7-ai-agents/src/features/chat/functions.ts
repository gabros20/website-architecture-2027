import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { listener } from "../../server/listen.server.ts";
import { boxOf, hasSandbox } from "../../server/sandbox.server.ts";
import { models } from "../../server/models.server.ts";
import { speaker } from "../../server/speak.server.ts";
import { signedIn } from "../account/functions.ts";
import { opinionsOf } from "../feedback/store.server.ts";
import { deleteConversation } from "../memory/store.server.ts";
import { boxName } from "../sandbox/tools.server.ts";
import { goOn, keepAlive } from "../runs/start.server.ts";
import { decide, say, stop } from "../runs/store.server.ts";
import { advanceFor } from "../team/plans.server.ts";
import { listThreads, readTurns } from "./store.server.ts";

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
    const db = await getDb();
    await stop(db, context.user.id, data);
    // Its helpers stop as well.
    await advanceFor(db, data);
  });

/** The yes or no to one exact call. True when nothing else is open and the answer goes on. */
export const decideCall = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(
    z.object({ run: Id, call: z.string().check(z.maxLength(200)), yes: z.boolean(), always: z.optional(z.boolean()) }),
  )
  .handler(async ({ context, data }) => {
    const db = await getDb();
    const goes = await decide(db, context.user.id, data);
    if (goes) keepAlive(getRequest(), goOn(db, data.run));
    return goes;
  });

/** Words for an answer that is being made. False when it has just ended: then they are a new question. */
export const sayMore = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ run: Id, text: z.string().check(z.trim(), z.minLength(1), z.maxLength(50_000)) }))
  .handler(async ({ context, data }) => say(await getDb(), context.user.id, data.run, data.text));

export const removeThread = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Id)
  .handler(async ({ context, data }) => {
    const mine = await deleteConversation(await getDb(), context.user.id, data);
    // Its sandbox too. One that can't be reached now is deleted there after a week without use.
    if (mine && hasSandbox()) keepAlive(getRequest(), boxOf(boxName(data)).remove().catch(console.error));
  });
