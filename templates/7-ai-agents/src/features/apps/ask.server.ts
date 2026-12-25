import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { models } from "../../server/models.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { instructions } from "../chat/instructions.ts";
import { addPart, type Part, type Status } from "../chat/part.ts";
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

/** Other apps have names of their own for a question. The same one again, after a lost connection, has to become the same
 * run here, and two people never meet. */
export function idFor(userId: string, app: string, ...name: string[]) {
  const hash = createHash("sha256")
    .update(JSON.stringify([userId, app, ...name]))
    .digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

/** Why there is no answer, for the other side. */
export const reasons: Partial<Record<Status, string>> = {
  waiting: "The person has to say yes or no first, and only they can, here:",
  modelDown: "The model didn't answer. Try again later.",
  refused: "The model won't answer this. Ask in another way.",
  limit: "The person has used up their limit. This page says when it goes on:",
  interrupted: "It broke off. Send it again as a new message.",
};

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
