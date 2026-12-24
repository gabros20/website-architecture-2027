import { isStepCount, streamText, type ModelMessage } from "ai";
import type { Model } from "../chat/model.ts";
import { aboutOf, type Part } from "../chat/part.ts";

type Request = Pick<Parameters<typeof streamText>[0], "instructions" | "tools"> & { messages: ModelMessage[] };

interface Going {
  /** It gets no tools any more and has to answer. */
  last: boolean;
  tell: (part: Part) => void;
  signal: AbortSignal;
}

/** Calls the model once. Says what to write down, also when it was stopped or broke off. */
export async function callModel(model: Model, threadId: string, request: Request, { last, tell, signal }: Going) {
  let [text, reached]: [string, boolean] = ["", false];
  let error: unknown;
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
