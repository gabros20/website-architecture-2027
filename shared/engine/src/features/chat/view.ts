import type { ModelMessage } from "ai";
import { madeIn } from "../artifacts/artifact.ts";
import { filesIn } from "./added.ts";
import { aboutOf, addPart, type Part, type Status } from "./part.ts";
import { sourcesIn } from "./sources.ts";

/** One question with its answer, as the page shows it. */
export interface Turn {
  id: string;
  question: string;
  /** The names of the files that came with it. */
  files?: string[];
  parts: Part[];
  status: Status;
}

type Operation = { runId: string; callId: string; tool: string; input: unknown; status: string; result: string | null };

const show = (value: unknown) =>
  (typeof value === "string" ? value : JSON.stringify(value)).replace(
    /(?![\n\t])[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,
    (sign) => `[U+${sign.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}]`,
  );

/** What the person is asked: every part of the input, in full. The model has no say in how it looks. A character that
 * can't be seen, or turns the text around, shows as its number. */
export function askPart({ callId, tool, input }: Operation): Part {
  const fields = Object.entries(input ?? {}).map(([name, value]): [string, string] => [show(name), show(value)]);
  return { type: "ask", id: callId, name: tool, fields };
}

/** What a tool did, without what it found: that stays here, except for the sources. */
export function resultPart({ callId, tool, status, result }: Operation): Part {
  const ok = status === "done";
  const why = status === "refused" || status === "unknown" ? { why: status } : {};
  return {
    type: "result",
    id: callId,
    ok,
    ...why,
    ...sourcesIn(ok, result ?? ""),
    ...madeIn(tool, ok, result ?? ""),
  } as Part;
}

/** The saved conversation as turns. What the browser doesn't need stays here: thinking, and the results of tools. */
export function toTurns(
  entries: { seq: number; message: ModelMessage }[],
  runs: { id: string; seq: number; status: Status }[],
  operations: Operation[] = [],
): Turn[] {
  return runs.map((run, i) => {
    const mine = entries.filter((e) => e.seq >= run.seq && e.seq < (runs[i + 1]?.seq ?? Infinity));
    const turn: Turn = { id: run.id, question: "", parts: [], status: run.status };
    for (const { message } of mine) {
      if (message.role === "user" && turn.question) turn.parts.push({ type: "said", text: textOf(message) });
      else if (message.role === "user") {
        turn.question = textOf(message);
        turn.files = filesIn(message);
      } else if (typeof message.content === "string") addPart(turn.parts, { type: "text", text: message.content });
      else
        for (const part of message.content)
          if (part.type === "text") addPart(turn.parts, { type: "text", text: part.text });
          else if (part.type === "tool-call") {
            const id = part.toolCallId;
            addPart(turn.parts, { type: "tool", id, name: part.toolName, about: aboutOf(part.input) });
            const op = operations.find((o) => o.runId === run.id && o.callId === id);
            if (op?.status === "asked") turn.parts.push(askPart(op));
            else if (op?.result != null) turn.parts.push(resultPart(op));
            else if (!op || !["working", "waiting", "away"].includes(run.status))
              turn.parts.push({ type: "result", id, ok: false });
          }
    }
    return turn;
  });
}

/** What an answer said last. */
export function lastWords(entries: { message: ModelMessage }[]) {
  const last = entries.findLast(({ message }) => message.role === "assistant")?.message.content ?? "";
  if (typeof last === "string") return last.trim();
  return last
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("")
    .trim();
}

export const textOf = ({ content }: ModelMessage) =>
  typeof content === "string" ? content : content[0]?.type === "text" ? content[0].text : "";
