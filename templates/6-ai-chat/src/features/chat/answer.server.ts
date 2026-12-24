import { isStepCount, streamText, type ModelMessage } from "ai";
import type { Db } from "../../server/db.server.ts";
import { costOf, mostOf } from "../usage/cost.ts";
import { hold, record, settle, type Limit } from "../usage/store.server.ts";
import { openCalls, resultOf } from "./calls.ts";
import type { Model } from "./model.ts";
import { aboutOf, addPart, type Part, type Status } from "./part.ts";
import { appendTo, endRun, readEntries, savePiece } from "./store.server.ts";
import { declared, use, type Tool } from "./tool.server.ts";

/** How often the model may be called for one answer. The last time it has to answer with what it has. */
const STEPS = 8;
/** Pieces are saved this often. The page gets every word at once. */
const EVERY = 350;

/** A guess on the safe side: 2.5 bytes for a token. English needs about 4, Chinese 3. */
const tokensIn = (text: string) => Math.ceil(Buffer.byteLength(text) / 2.5);

export interface Work {
  db: Db;
  run: { id: string; threadId: string; userId: string };
  instructions: string;
  model: Model;
  tools?: Record<string, Tool>;
  limits: Limit[];
  /** Hears every part at once. */
  onPart?: (part: Part) => void;
}

/**
 * Makes one answer. Each step is one call of the model, or the tools it asked for, and is written down before the next
 * one starts. Nobody has to listen: closing the page does not stop it, `stop()` does.
 */
export async function answer(work: Work): Promise<Status> {
  const { db, run, onPart } = work;
  const stopped = new AbortController();
  let [waiting, seq]: [Part[], number] = [[], 0];

  // One save at a time, in order.
  let saving = Promise.resolve();
  async function saveAfter(last: Promise<void>) {
    await last;
    const parts = waiting;
    waiting = [];
    if (!(await savePiece(db, run.id, ++seq, parts))) stopped.abort();
  }
  const save = () => (saving = saveAfter(saving));
  const tell = (part: Part) => {
    addPart(waiting, part);
    onPart?.(part);
  };
  const timer = setInterval(() => void save().catch(() => stopped.abort()), EVERY);

  let end: { status: Status; until?: string };
  try {
    end = await steps(work, tell, stopped.signal);
  } catch (error) {
    if (!stopped.signal.aborted) console.error(error);
    end = { status: stopped.signal.aborted ? "stopped" : "modelDown" };
  } finally {
    clearInterval(timer);
  }
  tell({ type: "end", ...end });
  await save().catch((error: unknown) => console.error(error));
  await endRun(db, run.id, end.status);
  return end.status;
}

async function steps(
  work: Work,
  tell: (part: Part) => void,
  signal: AbortSignal,
): Promise<{ status: Status; until?: string }> {
  const { db, run, model, tools = {}, limits } = work;
  for (let step = 1; step <= STEPS; step++) {
    const messages = (await readEntries(db, run.threadId)).map((entry) => entry.message);
    const request = { instructions: work.instructions, tools: declared(tools), messages };
    const size = tokensIn(JSON.stringify([request.instructions, messages, Object.values(tools).map((t) => t.about)]));

    const held = await hold(db, run.userId, limits, mostOf(size, model.output, model.price));
    if (!held.ok) return { status: "limit", until: held.until?.toISOString() };

    const call = await callModel(work, request, step === STEPS, tell, signal);
    // The answer, its cost and the end of the hold are one change: never one without the others. What was paid for is
    // counted even when the answer comes too late to be written down.
    const written = await db.transaction(async (tx) => {
      const tokens = call.tokens ?? { fresh: size, cached: 0, written: 0, output: tokensIn(call.text) };
      const cost = call.reached ? (call.cost ?? costOf(tokens, model.price)) : 0;
      await settle(tx, held.id, cost);
      if (call.reached)
        await record(tx, {
          userId: run.userId,
          about: run.id,
          model: model.id,
          ...tokens,
          cost,
          reported: call.cost !== undefined,
        });
      return appendTo(tx, run, call.messages);
    });
    if (call.error) throw call.error;
    if (!written) return { status: "interrupted" };

    const open = openCalls(call.messages);
    if (!open.length) return { status: "done" };
    const asker = { db, userId: run.userId, threadId: run.threadId, signal };
    const results = await Promise.all(
      open.map(async (wanted) => {
        const { ok, text } = await use(tools, wanted.toolName, wanted.input, asker);
        tell({ type: "result", id: wanted.toolCallId, ok });
        return resultOf(wanted, ok, text);
      }),
    );
    if (!(await db.transaction((tx) => appendTo(tx, run, [{ role: "tool", content: results }]))))
      return { status: "interrupted" };
  }
  return { status: "done" };
}

type Request = Pick<Parameters<typeof streamText>[0], "instructions" | "tools"> & { messages: ModelMessage[] };

/** Calls the model once. Says what to write down, also when it was stopped or broke off. */
async function callModel(
  { model, run }: Work,
  request: Request,
  last: boolean,
  tell: (part: Part) => void,
  signal: AbortSignal,
) {
  let [text, reached]: [string, boolean] = ["", false];
  let error: unknown;
  const result = streamText({
    ...request,
    model: model.model,
    maxOutputTokens: model.output,
    providerOptions: model.options?.(run.threadId),
    toolChoice: last && request.tools && Object.keys(request.tools).length ? "none" : undefined,
    stopWhen: isStepCount(1),
    abortSignal: signal,
    // Another try costs money too, so it has to go through the limits: the person asks again.
    maxRetries: 0,
    onError: () => {},
  });
  // These fail together with the stream, which already says why.
  for (const promise of [result.responseMessages, result.usage, result.providerMetadata, result.finishReason])
    void Promise.resolve(promise).catch(() => {});
  for await (const part of result.stream) {
    if (part.type === "text-delta") {
      reached = true;
      text += part.text;
      tell({ type: "text", text: part.text });
    } else if (part.type === "reasoning-delta" || part.type === "reasoning-start") {
      reached = true;
      tell({ type: "thinking" });
    } else if (part.type === "tool-call") {
      reached = true;
      tell({ type: "tool", id: part.toolCallId, name: part.toolName, about: aboutOf(part.input) });
      if (part.invalid) tell({ type: "result", id: part.toolCallId, ok: false });
    } else if (part.type === "error") error = part.error;
    else if (part.type === "abort") error = signal.reason;
  }
  // The library gives half an answer the same shape as a whole one. Only its text is worth keeping: signed thinking and
  // calls of tools are only valid as a whole.
  if (error) {
    const messages: ModelMessage[] = text.trim() ? [{ role: "assistant", content: text }] : [];
    return { messages, text, reached, error };
  }
  const [messages, usage, metadata] = await Promise.all([
    result.responseMessages,
    result.usage,
    result.providerMetadata,
  ]);
  const { inputTokens = 0, inputTokenDetails: input, outputTokens = 0 } = usage;
  const [cached, written] = [input.cacheReadTokens ?? 0, input.cacheWriteTokens ?? 0];
  const tokens = { fresh: Math.max(0, inputTokens - cached - written), cached, written, output: outputTokens };
  return { messages: messages as ModelMessage[], text, reached: true, tokens, cost: reported(metadata) };
}

/** OpenRouter says what a call cost, in dollars. */
function reported(metadata: Record<string, unknown> | undefined) {
  const cost = (metadata?.openrouter as { usage?: { cost?: number } } | undefined)?.usage?.cost;
  return typeof cost === "number" ? Math.ceil(cost * 1e9) : undefined;
}
