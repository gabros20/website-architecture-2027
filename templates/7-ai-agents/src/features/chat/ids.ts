import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";

/**
 * Results are found by the id of their call. Some models start counting anew in each answer, give two calls the same
 * id, or none. Then a call would get the result of an older one. Such a call gets an id from us.
 */
export function ownIds(before: Iterable<string>) {
  // Two that differ only in signs that some provider refuses would become the same one there.
  const used = new Set([...before].map(portable));
  const open = new Map<string, string>();
  const pick = (id: string) => {
    const mine = id && !used.has(portable(id)) ? id : crypto.randomUUID();
    used.add(portable(mine));
    return mine;
  };
  return new TransformStream<LanguageModelV4StreamPart, LanguageModelV4StreamPart>({
    transform(part, out) {
      if (part.type === "tool-input-start") {
        open.set(part.id, pick(part.id));
        out.enqueue({ ...part, id: open.get(part.id)! });
      } else if (part.type === "tool-input-delta" || part.type === "tool-input-end")
        out.enqueue({ ...part, id: open.get(part.id) ?? part.id });
      else if (part.type === "tool-call") {
        const toolCallId = open.get(part.toolCallId) ?? pick(part.toolCallId);
        open.delete(part.toolCallId);
        out.enqueue({ ...part, toolCallId });
      } else out.enqueue(part);
    },
  });
}

/** An id that every provider takes. Some models write dots and colons, which others refuse. */
export const portable = (id: string) => id.replace(/[^\w-]/g, "_").slice(0, 64);
