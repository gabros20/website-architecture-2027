import { z } from "../../lib/zod.ts";
import type { Status } from "../chat/part.ts";
import { tool, type Tool } from "../chat/tool.server.ts";
import { fileTools } from "../files/tools.server.ts";
import { answerOf, askFor, pageOf, WAIT, type Start } from "./ask.server.ts";

const next: Record<Exclude<Status, "done">, string> = {
  working: "Still at work. Call read_answer with this id in a few seconds.",
  away: "Still at work, its helpers too. Call read_answer with this id in a minute.",
  waiting:
    "The person has to say yes or no first, on the page in `see`. Tell them, then call read_answer with this id.",
  stopped: "The person stopped it.",
  modelDown: "The model didn't answer. Ask again later.",
  refused: "The model won't answer this. Ask in another way.",
  limit: "The person has used up their limit. The page in `see` says when it goes on.",
  interrupted: "It broke off. Ask again.",
};

const told = (id: string, { status, threadId, text }: Awaited<ReturnType<typeof answerOf>>) => ({
  id,
  conversation: threadId,
  see: pageOf(threadId),
  status,
  answer: text,
  ...(status !== "done" && { next: next[status] }),
});

/** What an app may do for the person over MCP. */
export const toolsForApps = (start: Start): Record<string, Tool> => ({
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
    run: async ({ question, id = crypto.randomUUID(), conversation = id }, { db, userId, signal }) => {
      await askFor(db, userId, id, conversation, question, start);
      return told(id, await answerOf(db, userId, id, signal));
    },
  }),
  read_answer: tool({
    risk: "read",
    gives: ["private", "strangers"],
    seconds: WAIT + 10,
    about: "Gives the answer to a question that was still open, by its id. Waits a moment for it.",
    input: z.object({ id: z.uuid() }),
    run: async ({ id }, { db, userId, signal }) => told(id, await answerOf(db, userId, id, signal)),
  }),
});
