import type { Made } from "../artifacts/artifact.ts";
import type { Source } from "./sources.ts";

/** How an answer stands. "waiting" is for a person, "away" for its helpers. The codes after "stopped" have a sentence in `problems`. */
export type Status =
  "working" | "waiting" | "away" | "done" | "stopped" | "modelDown" | "refused" | "limit" | "interrupted";

/** What the browser hears while an answer is made. */
export type Part =
  | { type: "text"; text: string }
  | { type: "thinking" }
  | { type: "tool"; id: string; name: string; about: string }
  | { type: "result"; id: string; ok: boolean; sources?: Source[]; made?: Made; why?: "refused" | "unknown" }
  /** The person has to say yes to exactly this. With `each` nobody can say "don't ask again". */
  | { type: "ask"; id: string; name: string; fields: [name: string, value: string][]; each?: true }
  /** What the person wrote in between. */
  | { type: "said"; text: string }
  /** Another server goes on. This is all there is so far. */
  | { type: "all"; parts: Part[] }
  | { type: "end"; status: Status; until?: string };

/** Who wrote a question when it wasn't the person: a model or a program that quotes one, or somebody else. */
export type By = "model" | "stranger";

const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

/** What a tool is busy with, in a few words: the first text of its input, such as what it searches for, or else its
 * steps, such as "click 12, scroll 3". A number alone says nothing to a person. */
export function aboutOf(input: unknown) {
  const values: unknown[] = Object.values(input ?? {});
  const steps = values
    .flatMap((value) => (Array.isArray(value) ? (value as unknown[]) : []))
    .flatMap((step) => (step && typeof step === "object" ? Object.entries(step).slice(0, 1) : []))
    .map(([name, value]: [string, unknown]) =>
      typeof value === "string" || typeof value === "number" ? `${name} ${value}` : name,
    );
  const text =
    values.filter((value) => typeof value === "string").find((value) => !UUID.test(value)) ?? steps.join(", ");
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
