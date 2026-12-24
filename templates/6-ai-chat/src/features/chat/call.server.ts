import { isStepCount, streamText, type ModelMessage } from "ai";
import { openCalls } from "./calls.ts";
import type { Model } from "./model.ts";
import { aboutOf, type Part } from "./part.ts";

type Request = Pick<Parameters<typeof streamText>[0], "instructions" | "tools"> & { messages: ModelMessage[] };

interface Going {
  /** It gets no tools any more and has to answer. */
  last: boolean;
  tell: (part: Part) => void;
  signal: AbortSignal;
}

/** Calls the model once. Says what to write down, also when it was stopped or broke off. */
export async function callModel(model: Model, threadId: string, request: Request, { last, tell, signal }: Going) {
  const startedAt = new Date();
  let text = "";
  let first: number | undefined;
  let error: unknown;
  const answers = () => (first ??= Date.now() - startedAt.getTime());
  const result = streamText({
    ...request,
    model: model.model,
    maxOutputTokens: model.output,
    providerOptions: model.options?.(threadId),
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
      answers();
      text += part.text;
      tell({ type: "text", text: part.text });
    } else if (part.type === "reasoning-delta" || part.type === "reasoning-start") {
      answers();
      tell({ type: "thinking" });
    } else if (part.type === "tool-call") {
      answers();
      tell({ type: "tool", id: part.toolCallId, name: part.toolName, about: aboutOf(part.input) });
      if (part.invalid) tell({ type: "result", id: part.toolCallId, ok: false });
    } else if (part.type === "error") error = part.error;
    else if (part.type === "abort") error = signal.reason;
  }
  // The library gives half an answer the same shape as a whole one. Only its text is worth keeping: signed thinking and
  // calls of tools are only valid as a whole.
  const half: ModelMessage[] = text.trim() ? [{ role: "assistant", content: text }] : [];
  if (error) {
    return {
      messages: half,
      cut: false,
      text,
      reached: first !== undefined,
      error,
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
  const { inputTokens = 0, inputTokenDetails: input, outputTokens = 0 } = usage;
  const [cached, written] = [input.cacheReadTokens ?? 0, input.cacheWriteTokens ?? 0];
  const tokens = { fresh: Math.max(0, inputTokens - cached - written), cached, written, output: outputTokens };
  const cost = reported(metadata);
  // It reached the longest answer that it may give. When that was in a call of a tool, the model hears that the call was
  // no good and can go on. Otherwise this is only half an answer, and nobody should take it for a whole one.
  const messages = whole as ModelMessage[];
  const cut = why === "length" && !openCalls(messages).length;
  return { messages: cut ? half : messages, cut, text, reached: true, tokens, cost, startedAt, first, failed: false };
}

/** OpenRouter says what a call cost, in dollars. */
function reported(metadata: Record<string, unknown> | undefined) {
  const cost = (metadata?.openrouter as { usage?: { cost?: number } } | undefined)?.usage?.cost;
  return typeof cost === "number" ? Math.ceil(cost * 1e9) : undefined;
}
