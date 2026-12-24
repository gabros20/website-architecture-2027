import type { ModelMessage } from "ai";
import { aboutOf, addPart, type Part, type Status } from "./part.ts";

/** One question with its answer, as the page shows it. */
export interface Turn {
  id: string;
  question: string;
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
      if (message.role === "user") turn.question = textOf(message);
      else if (typeof message.content === "string") addPart(turn.parts, { type: "text", text: message.content });
      else
        for (const part of message.content)
          if (part.type === "text") addPart(turn.parts, { type: "text", text: part.text });
          else if (part.type === "tool-call")
            addPart(turn.parts, { type: "tool", id: part.toolCallId, name: part.toolName, about: aboutOf(part.input) });
          else if (part.type === "tool-result")
            addPart(turn.parts, { type: "result", id: part.toolCallId, ok: part.output.type !== "error-text" });
    }
    return turn;
  });
}

const textOf = ({ content }: ModelMessage) =>
  typeof content === "string" ? content : content.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n");
