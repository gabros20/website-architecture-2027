import type { ModelMessage } from "ai";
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

/** The saved conversation as turns. What the browser doesn't need stays here: thinking, and the results of tools. */
export function toTurns(
  entries: { seq: number; message: ModelMessage }[],
  runs: { id: string; seq: number; status: Status }[],
): Turn[] {
  return runs.map((run, i) => {
    const mine = entries.filter((e) => e.seq >= run.seq && e.seq < (runs[i + 1]?.seq ?? Infinity));
    const turn: Turn = { id: run.id, question: "", parts: [], status: run.status };
    for (const { message } of mine) {
      if (message.role === "user") {
        turn.question = textOf(message);
        turn.files = filesIn(message);
      } else if (typeof message.content === "string") addPart(turn.parts, { type: "text", text: message.content });
      else
        for (const part of message.content)
          if (part.type === "text") addPart(turn.parts, { type: "text", text: part.text });
          else if (part.type === "tool-call")
            addPart(turn.parts, { type: "tool", id: part.toolCallId, name: part.toolName, about: aboutOf(part.input) });
          else if (part.type === "tool-result") {
            const ok = part.output.type === "text";
            const found = part.output.type === "text" ? sourcesIn(ok, part.output.value) : {};
            addPart(turn.parts, { type: "result", id: part.toolCallId, ok, ...found });
          }
    }
    return turn;
  });
}

const textOf = ({ content }: ModelMessage) =>
  typeof content === "string" ? content : content[0]?.type === "text" ? content[0].text : "";
