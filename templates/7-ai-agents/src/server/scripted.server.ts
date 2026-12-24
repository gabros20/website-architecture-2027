import type { LanguageModelV4, LanguageModelV4CallOptions, LanguageModelV4StreamPart } from "@ai-sdk/provider";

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
  /** Milliseconds between two words. */
  slow?: number;
};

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
      const { say = "", use = [], breaks, cut, down, slow = 0 } = script(request);
      if (down) return Promise.reject(new Error("The model is down"));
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
          yield { type: "error", error: new Error("The connection broke") };
          return;
        }
        if (words.length) yield { type: "text-end", id: "1" };
        for (const { name, input } of use)
          yield { type: "tool-call", toolCallId: crypto.randomUUID(), toolName: name, input: JSON.stringify(input) };
        const input = Math.ceil(JSON.stringify(request.prompt).length / 4);
        yield {
          type: "finish",
          finishReason: { unified: cut ? "length" : use.length ? "tool-calls" : "stop", raw: undefined },
          usage: {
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
