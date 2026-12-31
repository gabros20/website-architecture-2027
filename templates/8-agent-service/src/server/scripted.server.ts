import type {
  LanguageModelV4,
  LanguageModelV4CallOptions,
  LanguageModelV4StreamPart,
  LanguageModelV4ToolCall,
} from "@ai-sdk/provider";
import { APICallError } from "ai";

/** What the scripted model does next: say something, use tools, or fail. */
export type Line = {
  say?: string;
  use?: { name: string; input: unknown }[];
  /** Breaks off after the text. */
  breaks?: boolean;
  /** Ends in the middle, because the answer got too long. */
  cut?: boolean;
  /** Does not answer at all. */
  down?: boolean;
  /** The provider says no with this number, such as 429 or 400. */
  status?: number;
  /** What it says with that number. */
  why?: string;
  /** Won't go on, as a rule of its provider. */
  refuses?: boolean;
  /** Sends nothing any more after the text, and doesn't hang up either. */
  silent?: boolean;
  /** Calls of tools exactly as given: with a broken input, or an id that was there before.
   * With `slow` the input comes word by word, with so many milliseconds between them. */
  raw?: (Pick<LanguageModelV4ToolCall, "toolCallId" | "toolName" | "input"> & { slow?: number })[];
  /** Milliseconds between two words. */
  slow?: number;
  /** Doesn't say how many tokens it was. */
  uncounted?: boolean;
};

/** What a real provider throws. It asks for the next try at once, so a test doesn't have to wait. */
const says = (statusCode: number | undefined, message: string) =>
  new APICallError({
    message,
    url: "script",
    requestBodyValues: {},
    ...(statusCode && { statusCode }),
    responseHeaders: { "retry-after-ms": "1" },
    isRetryable: statusCode === undefined || statusCode === 429 || statusCode >= 500,
  });

/**
 * A model that answers from a script: for tests and for the public demo. It costs nothing, needs no key and always
 * says the same. It gets the whole request, so a script can look at what the real model would have seen.
 */
export function scripted(script: (request: LanguageModelV4CallOptions) => Line): LanguageModelV4 {
  return {
    specificationVersion: "v4",
    provider: "scripted",
    modelId: "scripted",
    supportedUrls: {},
    doGenerate: () => Promise.reject(new Error("The scripted model only streams")),
    doStream(request) {
      const {
        say = "",
        use = [],
        raw = [],
        breaks,
        cut,
        down,
        refuses,
        silent,
        uncounted,
        slow = 0,
        ...line
      } = script(request);
      const { status = down ? 503 : undefined, why = "The model is down" } = line;
      if (status) return Promise.reject(says(status, why));
      const words = say.match(/\S+\s*/g) ?? [];
      async function* parts(): AsyncGenerator<LanguageModelV4StreamPart> {
        yield { type: "stream-start", warnings: [] };
        if (words.length) yield { type: "text-start", id: "1" };
        for (const delta of words) {
          if (slow) await new Promise((done) => setTimeout(done, slow));
          request.abortSignal?.throwIfAborted();
          yield { type: "text-delta", id: "1", delta };
        }
        if (breaks) {
          yield { type: "error", error: says(undefined, "The connection broke") };
          return;
        }
        if (silent)
          await new Promise((_, no) => request.abortSignal?.addEventListener("abort", () => no(new Error("Stopped"))));
        if (words.length) yield { type: "text-end", id: "1" };
        for (const { name, input } of use)
          yield { type: "tool-call", toolCallId: crypto.randomUUID(), toolName: name, input: JSON.stringify(input) };
        for (const { slow: pause, ...call } of raw) {
          if (pause) {
            yield { type: "tool-input-start", id: call.toolCallId, toolName: call.toolName };
            for (const delta of call.input.match(/\S+\s*/g) ?? []) {
              await new Promise((done) => setTimeout(done, pause));
              request.abortSignal?.throwIfAborted();
              yield { type: "tool-input-delta", id: call.toolCallId, delta };
            }
            yield { type: "tool-input-end", id: call.toolCallId };
          }
          yield { type: "tool-call", ...call };
        }
        const input = Math.ceil(JSON.stringify(request.prompt).length / 4);
        yield {
          type: "finish",
          finishReason: {
            unified: cut ? "length" : refuses ? "content-filter" : use.length || raw.length ? "tool-calls" : "stop",
            raw: undefined,
          },
          usage: uncounted
            ? {
                inputTokens: { total: undefined, noCache: undefined, cacheRead: undefined, cacheWrite: undefined },
                outputTokens: { total: undefined, text: undefined, reasoning: undefined },
              }
            : {
                inputTokens: { total: input, noCache: input, cacheRead: 0, cacheWrite: 0 },
                outputTokens: { total: words.length, text: words.length, reasoning: 0 },
              },
        };
      }
      const made = parts();
      const stream = new ReadableStream<LanguageModelV4StreamPart>({
        async pull(out) {
          const next = await made.next();
          if (next.done) out.close();
          else out.enqueue(next.value);
        },
      });
      return Promise.resolve({ stream });
    },
  };
}
