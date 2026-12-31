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

type Operation = {
  runId: string;
  callId: string;
  tool: string;
  input: unknown;
  status: string;
  result: string | null;
  shape?: string | null;
};

/** Shows nothing, or as good as nothing: control and format signs, blanks that aren't the usual ones. */
const HIDDEN = /(?!\n|\t| |\u00a0|\u202f|\ufe0f)[\p{Cc}\p{Cf}\p{Z}\p{Default_Ignorable_Code_Point}\u2800]/gu;

const show = (value: unknown) =>
  (typeof value === "string" ? value : JSON.stringify(value))
    .replace(HIDDEN, (sign) => `[U+${sign.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}]`)
    // So much emptiness only pushes the rest out of sight.
    .replace(/\n(?:[ \t]*\n){4,}/g, (gap) => `\n[${gap.split("\n").length - 2} empty lines]\n`)
    .replace(/[ \t\u00a0\u202f]{40,}/g, (gap) => `[${gap.length} spaces]`);

/** The shape of a tool that asks each time begins with this. */
export const EACH = "each:";
export const asksEach = (shape?: string | null) => !!shape?.startsWith(EACH);

/** What the person is asked: every part of the input, in full. The model has no say in how it looks. A character that
 * can't be seen, or turns the text around, shows as its number. */
export function askPart({ callId, tool, input, shape }: Operation): Part {
  const fields = Object.entries(input ?? {}).map(([name, value]): [string, string] => [show(name), show(value)]);
  return { type: "ask", id: callId, name: tool, fields, ...(asksEach(shape) && { each: true }) };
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

/** What an answer said last. One that ended early may have ended with a call of a tool, so then it is what it said
 * before that. */
export const lastWords = (entries: { message: ModelMessage }[]) =>
  entries.map(({ message }) => saidIn(message)).findLast(Boolean) ?? "";

function saidIn({ role, content }: ModelMessage) {
  if (role !== "assistant") return "";
  if (typeof content === "string") return content.trim();
  const words = content.flatMap((part) => (part.type === "text" ? [part.text] : []));
  return words.join("").trim();
}

export const textOf = ({ content }: ModelMessage) =>
  typeof content === "string" ? content : content[0]?.type === "text" ? content[0].text : "";
