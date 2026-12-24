import { setTimeout as sleep } from "node:timers/promises";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { models } from "../../server/models.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { instructions } from "../chat/instructions.ts";
import { addPart, type Part } from "../chat/part.ts";
import { ask, readPieces } from "../chat/store.server.ts";

/** An app waits so long for an answer. After that it asks again: some give up on a call after a minute. */
export const WAIT = 25;

/** Lets the server work on an answer after the app has hung up. */
export type Start = (run: string) => void;

/** Asks the assistant for another app. The same `id` twice is one question. */
export async function askFor(db: Db, userId: string, id: string, threadId: string, text: string, start: Start) {
  const model = models()[0]!.id;
  const asked = await ask(db, userId, { id, threadId, text, model, instructions, fromApp: true });
  if (asked === "missing") throw new Refused("There is no such conversation");
  if (asked === "busy") throw new Refused("This conversation is still busy with the question before");
  if (!asked.again) start(id);
}

/** Where the person sees the whole conversation, and says yes or no. */
export const pageOf = (threadId: string) => `${env().SITE_URL}/chat/${threadId}`;

/** What the assistant said, without its steps. */
export const textOf = (parts: Part[]) =>
  parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n\n");

/** The answer as far as it is, when it is over or the time is up. */
export async function answerOf(db: Db, userId: string, id: string, signal: AbortSignal, seconds = WAIT) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    const now = await readPieces(db, userId, id, 0);
    if (!now) throw new Refused("There is no such answer");
    const { status, threadId } = now;
    if ((status !== "working" && status !== "away") || Date.now() >= end)
      return { status, threadId, text: textOf(now.rows.flatMap((row) => row.parts).reduce<Part[]>(addPart, [])) };
    await sleep(500, undefined, { signal });
  }
}
