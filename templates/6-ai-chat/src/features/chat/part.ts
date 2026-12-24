/** How an answer ended. The codes other than "done" and "stopped" have a sentence in `problems`. */
export type Status = "working" | "done" | "stopped" | "modelDown" | "limit" | "interrupted";

/** What the browser hears while an answer is made. */
export type Part =
  | { type: "text"; text: string }
  | { type: "thinking" }
  | { type: "tool"; id: string; name: string; about: string }
  | { type: "result"; id: string; ok: boolean }
  | { type: "end"; status: Status; until?: string };

/** What a tool is busy with, in a few words: the first text of its input, such as what it searches for. */
export function aboutOf(input: unknown) {
  const text = Object.values(input ?? {}).find((value) => typeof value === "string") ?? "";
  return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}

/** Adds a part to a list and joins text that belongs together. */
export function addPart(parts: Part[], part: Part) {
  const last = parts.at(-1);
  if (part.type === "text" && last?.type === "text")
    parts[parts.length - 1] = { type: "text", text: last.text + part.text };
  else if (part.type !== "thinking" || last?.type !== "thinking") parts.push(part);
  return parts;
}
