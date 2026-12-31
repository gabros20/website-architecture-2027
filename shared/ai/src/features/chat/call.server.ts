import { APICallError, isStepCount, streamText, wrapLanguageModel, type ModelMessage } from "ai";
import { ownIds } from "./ids.ts";
import { tokensIn, type Tokens } from "../usage/cost.ts";
import { mayHaveCost } from "../usage/pay.server.ts";
import type { Model } from "./model.ts";
import { aboutOf, type Part } from "./part.ts";
import { Empty, Silent, troubleOf, type Trouble } from "./trouble.ts";

type Request = Pick<Parameters<typeof streamText>[0], "instructions" | "tools"> & { messages: ModelMessage[] };

interface Going {
  /** It gets no tools any more and has to answer. */
  last: boolean;
  tell: (part: Part) => void;
  signal: AbortSignal;
  /** Ids of calls that the request doesn't show any more, because notes have taken their place. */
  used?: string[];
}

/** What came of a call. */
export interface Called {
  /** What to write down. */
  messages: ModelMessage[];
  text: string;
  /** Everything that came, also thinking and the beginning of a call. It is paid for, so it counts when nobody says how
   * much it was. */
  heard: string;
  /** Only half an answer: it reached the longest that it may be. */
  cut: boolean;
  /** Somebody answered, so it costs money. */
  reached: boolean;
  /** Nobody did, and it may cost something all the same: the line broke, the model went silent, or somebody pressed stop
   * while it was at work. */
  doubt?: boolean;
  /** What went wrong, and what that means for the next call. Without `trouble` somebody pressed stop. */
  error?: unknown;
  trouble?: Trouble | undefined;
  failed: boolean;
  /** Empty when nobody says how many there were: it broke off, or the provider keeps it to itself. */
  tokens?: Tokens;
  /** What the provider says that it cost. */
  cost?: number | undefined;
  startedAt: Date;
  /** Milliseconds to the first word. */
  first: number | undefined;
}

/** Seconds without a word after which nobody can be there any more. Long, because some providers don't show that their
 * model thinks. */
const PATIENCE = 300;

/** Calls the model once. */
export async function callModel(
  model: Model,
  threadId: string,
  request: Request,
  { last, tell, signal, used }: Going,
): Promise<Called> {
  const startedAt = new Date();
  let text = "";
  let heard = "";
  let first: number | undefined;
  let error: unknown;
  /** The request is on its way, and the provider has begun with it. */
  let [isSent, isTaken] = [false, false];
  const answers = () => (first ??= Date.now() - startedAt.getTime());
  const patience = (model.patience ?? PATIENCE) * 1000;
  const result = streamText({
    ...request,
    instructions: withMark(request.instructions, model.shared),
    model: withOwnIds(model.model, request.messages, used, (now) => {
      isSent = true;
      isTaken ||= now === "taken";
    }),
    maxOutputTokens: model.output,
    providerOptions: model.options?.(threadId),
    toolChoice: last && request.tools && Object.keys(request.tools).length ? "none" : undefined,
    stopWhen: isStepCount(1),
    abortSignal: signal,
    timeout: { firstChunkMs: patience, chunkMs: patience },
    // Another try costs money too, so it has to go through the limits. Whoever called decides: see trouble.ts.
    maxRetries: 0,
    onError: () => {},
  });
  // These fail together with the stream, which already says why.
  for (const promise of [result.responseMessages, result.usage, result.providerMetadata, result.finishReason])
    void Promise.resolve(promise).catch(() => {});
  for await (const part of result.stream) {
    if (part.type === "text-delta") {
      answers();
      text += part.text;
      heard += part.text;
      tell({ type: "text", text: part.text });
    } else if (part.type === "reasoning-delta" || part.type === "reasoning-start") {
      answers();
      if (part.type === "reasoning-delta") heard += part.text;
      tell({ type: "thinking" });
    } else if (part.type === "tool-input-start" || part.type === "tool-input-delta") {
      answers();
      if (part.type === "tool-input-delta") heard += part.delta;
    } else if (part.type === "tool-call") {
      answers();
      tell({ type: "tool", id: part.toolCallId, name: part.toolName, about: aboutOf(part.input) });
      if (part.invalid) tell({ type: "result", id: part.toolCallId, ok: false });
    } else if (part.type === "error") error = part.error;
    else if (part.type === "abort") error = signal.aborted ? signal.reason : new Silent("The model went silent");
  }
  // The library gives half an answer the same shape as a whole one. Only its text is worth keeping: signed thinking and
  // calls of tools are only valid as a whole.
  const half: ModelMessage[] = text.trim() ? [{ role: "assistant", content: text }] : [];
  if (error) {
    const trouble = signal.aborted ? undefined : troubleOf(error);
    const reached = first !== undefined;
    // What a provider refuses comes with a number. Everything else after it began is a line that broke.
    const isNo = APICallError.isInstance(error) && !!error.statusCode;
    const isBroken = signal.aborted || error instanceof Silent || mayHaveCost(error);
    const doubt = !reached && !isNo && (isTaken || (isSent && isBroken));
    return {
      messages: half,
      cut: false,
      text,
      heard,
      reached,
      doubt,
      error,
      trouble,
      startedAt,
      first,
      failed: !signal.aborted,
    };
  }
  const [whole, why, usage, metadata] = await Promise.all([
    result.responseMessages,
    result.finishReason,
    result.usage,
    result.providerMetadata,
  ]);
  const { inputTokens = 0, inputTokenDetails: input, outputTokens = tokensIn(heard) } = usage;
  const [cached, written] = [input.cacheReadTokens ?? 0, input.cacheWriteTokens ?? 0];
  const fresh = Math.max(0, inputTokens - cached - written);
  const reasoning = usage.outputTokenDetails.reasoningTokens;
  const counted = { fresh, cached, written, output: outputTokens, reasoning };
  const tokens = usage.inputTokens === undefined ? undefined : counted;
  const cost = reported(metadata);
  // It reached the longest answer that it may give. When that was in a call of a tool, the model hears that the call was
  // no good and can go on. Otherwise this is only half an answer, and nobody should take it for a whole one.
  const messages = (whole as ModelMessage[]).map((message) => (why === "length" ? withReason(message) : message));
  const called = messages.some(({ content }) => asks(content));
  const cut = why === "length" && !called;
  const made = { text, heard, reached: true, ...(tokens && { tokens }), cost, startedAt, first };
  // What went wrong is kept without its calls: nobody will do them.
  const wrong = { ...made, messages: half, cut: false, failed: true };
  if (why === "content-filter") return { ...wrong, error: new Error("The model refused"), trouble: "refused" };
  // Without a word and without a call there is nothing to go on with, whatever reason the provider gives. When all of its
  // length went into thinking, another try would end the same.
  if (!text.trim() && !called && !cut) return { ...wrong, error: new Empty("An empty answer"), trouble: "again" };
  if (why === "error" && !called) return { ...wrong, error: new Error("The model broke off"), trouble: "again" };
  return { ...made, messages: cut ? half : messages, cut, failed: false };
}

const withMark = (instructions: Request["instructions"], providerOptions: Model["shared"]) =>
  providerOptions && typeof instructions === "string"
    ? { role: "system" as const, content: instructions, providerOptions }
    : instructions;

const asks = (content: ModelMessage["content"]) =>
  typeof content !== "string" && content.some((part) => part.type === "tool-call");

const CUT = "The answer reached its longest length inside this call, so nothing happened. Do it in smaller parts.";

/** The library answers a call that broke off by itself, with the place in the JSON where it ended. That helps nobody. */
const withReason = (message: ModelMessage): ModelMessage =>
  message.role === "tool"
    ? {
        ...message,
        content: message.content.map((part) =>
          part.type === "tool-result" ? { ...part, output: { type: "error-text", value: CUT } } : part,
        ),
      }
    : message;

const withOwnIds = (
  model: Model["model"],
  messages: ModelMessage[],
  before: string[] = [],
  tell: (now: "sent" | "taken") => void,
) =>
  wrapLanguageModel({
    model,
    middleware: {
      specificationVersion: "v4",
      async wrapStream({ doStream }) {
        tell("sent");
        const { stream, ...rest } = await doStream();
        tell("taken");
        const used = [...before];
        for (const { role, content } of messages)
          if (role === "assistant" && typeof content !== "string")
            for (const part of content) if (part.type === "tool-call") used.push(part.toolCallId);
        return { ...rest, stream: stream.pipeThrough(ownIds(used)) };
      },
    },
  });

/** OpenRouter says what a call cost, in dollars. */
function reported(metadata: Record<string, unknown> | undefined) {
  const cost = (metadata?.openrouter as { usage?: { cost?: number } } | undefined)?.usage?.cost;
  return typeof cost === "number" ? Math.ceil(cost * 1e9) : undefined;
}
