import { setTimeout as sleep } from "node:timers/promises";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { models } from "../../server/models.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { addPart, type Part, type Status } from "../chat/part.ts";
import { ask, readPieces } from "../chat/store.server.ts";
import { instructions } from "../chat/instructions.ts";
import { tool, type Tool } from "../chat/tool.server.ts";
import { fileTools } from "../files/tools.server.ts";

/** An app waits so long for an answer. After that it asks again: some give up on a call after a minute. */
const WAIT = 25;

const next: Record<Exclude<Status, "done">, string> = {
  working: "Still at work. Call read_answer with this id in a few seconds.",
  away: "Still at work, its helpers too. Call read_answer with this id in a minute.",
  waiting:
    "The person has to say yes or no first, on the page in `see`. Tell them, then call read_answer with this id.",
  stopped: "The person stopped it.",
  modelDown: "The model didn't answer. Ask again later.",
  limit: "The person has used up their limit. The page in `see` says when it goes on.",
  interrupted: "It broke off. Ask again.",
};

/** The answer as far as it is, when it is over or the time is up. */
async function answerOf(db: Db, userId: string, id: string, signal: AbortSignal, seconds = WAIT) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    const now = await readPieces(db, userId, id, 0);
    if (!now) throw new Refused("There is no such answer");
    const over = now.status !== "working" && now.status !== "away";
    if (over || Date.now() >= end) {
      const parts = now.rows.flatMap((row) => row.parts).reduce<Part[]>(addPart, []);
      const text = parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n\n");
      return { answer: text, status: now.status, ...(now.status !== "done" && { next: next[now.status] }) };
    }
    await sleep(500, undefined, { signal });
  }
}

/** What another app may do for the person. `start` lets the server work on an answer after the app has hung up. */
export const toolsForApps = (start: (run: string) => void): Record<string, Tool> => ({
  ...fileTools,
  ask_assistant: tool({
    risk: "safe_write",
    seconds: WAIT + 10,
    about:
      "Asks the assistant of the person, which knows their files, memory and connected services, and can work on longer tasks. Gives the answer, or an id to ask for it with read_answer. Send the same new UUID as `id` when you repeat a call that got lost, so the work isn't done twice. Send `conversation` to go on with an earlier one.",
    input: z.object({
      question: z.string().check(z.trim(), z.minLength(1), z.maxLength(50_000)),
      id: z.optional(z.uuid()),
      conversation: z.optional(z.uuid()),
    }),
    run: async ({ question, id = crypto.randomUUID(), conversation }, { db, userId, signal }) => {
      const threadId = conversation ?? id;
      const model = models()[0]!.id;
      const asked = await ask(db, userId, { id, threadId, text: question, model, instructions, fromApp: true });
      if (asked === "missing") throw new Refused("There is no such conversation");
      if (asked === "busy") throw new Refused("This conversation is still busy with the question before");
      if (!asked.again) start(id);
      const see = `${env().SITE_URL}/chat/${threadId}`;
      return { id, conversation: threadId, see, ...(await answerOf(db, userId, id, signal)) };
    },
  }),
  read_answer: tool({
    risk: "read",
    seconds: WAIT + 10,
    about: "Gives the answer to a question that was still open, by its id. Waits a moment for it.",
    input: z.object({ id: z.uuid() }),
    run: ({ id }, { db, userId, signal }) => answerOf(db, userId, id, signal),
  }),
});
