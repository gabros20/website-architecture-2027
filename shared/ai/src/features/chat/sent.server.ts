import { asSchema, jsonSchema, tool, type ModelMessage, type ToolSet } from "ai";
import { and, desc, eq, lte } from "drizzle-orm";
import type { z } from "../../lib/zod.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { tokensIn } from "../usage/cost.ts";
import { portable } from "./ids.ts";
import { readEntries } from "./store.server.ts";
import { notes, threads } from "./tables.server.ts";

/** A tool as the model got to see it. */
export interface Shown {
  name: string;
  about: string;
  schema: object;
}

type Tools = Record<string, { about: string; input: z.ZodMiniType; schema?: Record<string, unknown> }>;

/** The tools as the model sees them, always in the same order. It can only ask for one: we run it. */
export const shown = (tools: Tools): Promise<Shown[]> =>
  Promise.all(
    Object.keys(tools)
      .toSorted()
      .map(async (name) => {
        const { about, input, schema } = tools[name]!;
        return { name, about, schema: schema ?? ((await asSchema(input).jsonSchema) as object) };
      }),
  );

export const toolSet = (list: Shown[]): ToolSet =>
  Object.fromEntries(list.map((t) => [t.name, tool({ description: t.about, inputSchema: jsonSchema(t.schema) })]));

/**
 * Before the first call for a question. Other tools, another model or new notes come in now, not in the middle of an
 * answer. Some models refuse a request when anything before their own thinking has changed. So thinking from before a
 * change stays out.
 */
export async function renew(tx: Tx, run: { threadId: string; seq: number }, model: string, tools: Shown[]) {
  const [thread] = await tx.select().from(threads).where(eq(threads.id, run.threadId));
  const [newest] = await tx
    .select({ seq: notes.seq })
    .from(notes)
    .where(and(eq(notes.threadId, run.threadId), lte(notes.seq, run.seq)))
    .orderBy(desc(notes.seq))
    .limit(1);
  const cut = newest?.seq ?? null;
  const same = JSON.stringify(thread!.tools) === JSON.stringify(tools) && thread!.model === model;
  if (same && thread!.notes === cut) return;
  await tx.update(threads).set({ tools, model, notes: cut, clean: thread!.length }).where(eq(threads.id, run.threadId));
}

/** What the model gets next, and how long that is. The same conversation always gives the same request. */
export async function readSent(db: Db, threadId: string) {
  const [thread] = await db.select().from(threads).where(eq(threads.id, threadId));
  const { instructions, tools, clean, notes: cut } = thread!;
  const entries = await readEntries(db, threadId, cut ?? 0);
  const messages = entries.flatMap(({ seq, message }) => (seq < clean ? withoutThinking(message) : [message]));
  if (cut !== null) {
    const [row] = await db
      .select({ text: notes.text })
      .from(notes)
      .where(and(eq(notes.threadId, threadId), eq(notes.seq, cut)));
    messages.unshift(...opening(cut, row!.text));
  }
  const request = { instructions, tools: toolSet(tools ?? []), messages };
  return { thread: thread!, entries, request, size: tokensIn(JSON.stringify([instructions, tools, messages])) };
}

/** Thinking is signed for exactly what came before it, and the numbers of a provider belong to it. The next model may
 * be from somebody else, who doesn't take every id. */
export function withoutThinking(message: ModelMessage): ModelMessage[] {
  const own = { providerOptions: undefined };
  if (message.role === "tool")
    return [
      {
        ...message,
        ...own,
        content: message.content.map((part) =>
          part.type === "tool-result" ? { ...part, toolCallId: portable(part.toolCallId) } : part,
        ),
      },
    ];
  if (message.role !== "assistant" || typeof message.content === "string") return [{ ...message, ...own }];
  const content = message.content
    .filter((part) => part.type !== "reasoning")
    .map((part) =>
      part.type === "tool-call"
        ? { ...part, ...own, toolCallId: portable(part.toolCallId) }
        : part.type === "tool-result"
          ? { ...part, ...own, toolCallId: portable(part.toolCallId) }
          : { ...part, ...own },
    );
  return content.length ? [{ role: "assistant", content }] : [];
}

/** Notes hold words from files and pages, so they come as the result of a tool and not as an instruction. */
function opening(cut: number, text: string): ModelMessage[] {
  const call = { toolCallId: `notes-${cut}`, toolName: "look_back" };
  return [
    { role: "user", content: "The beginning of our conversation is in your notes. Read them, then go on." },
    { role: "assistant", content: [{ type: "tool-call", ...call, input: {} }] },
    { role: "tool", content: [{ type: "tool-result", ...call, output: { type: "text", value: text } }] },
  ];
}
