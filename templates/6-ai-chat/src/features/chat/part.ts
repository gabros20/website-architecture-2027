import type { Source } from "./sources.ts";

/** How an answer ended. The codes other than "done" and "stopped" have a sentence in `problems`. */
export type Status = "working" | "done" | "stopped" | "modelDown" | "refused" | "limit" | "interrupted";

/** What the browser hears while an answer is made. */
export type Part =
  | { type: "text"; text: string }
  | { type: "thinking" }
  | { type: "tool"; id: string; name: string; about: string }
  | { type: "result"; id: string; ok: boolean; sources?: Source[] }
  /** This is all there is so far. A half answer that nobody will finish is gone. */
  | { type: "all"; parts: Part[] }
  | { type: "end"; status: Status; until?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

/** What a tool is busy with, in a few words: the first text of its input, such as what it searches for. A number
 * says nothing to a person. */
export function aboutOf(input: unknown) {
  const texts = Object.values(input ?? {}).filter((value) => typeof value === "string");
  const text = texts.find((value) => !UUID.test(value)) ?? "";
  return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}

/** Adds a part to a list and joins text that belongs together. */
export function addPart(parts: Part[], part: Part) {
  if (part.type === "all") {
    parts.splice(0, parts.length, ...part.parts);
    return parts;
  }
  const last = parts.at(-1);
  if (part.type === "text" && last?.type === "text")
    parts[parts.length - 1] = { type: "text", text: last.text + part.text };
  else if (part.type !== "thinking" || last?.type !== "thinking") parts.push(part);
  return parts;
}
