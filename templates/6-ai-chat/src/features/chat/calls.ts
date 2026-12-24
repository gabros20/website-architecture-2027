import type { ModelMessage, ToolCallPart, ToolModelMessage } from "ai";

/** What the model asked for and did not get yet. */
export function openCalls(messages: ModelMessage[]) {
  const calls: ToolCallPart[] = [];
  const answered = new Set<string>();
  for (const { content } of messages)
    for (const part of typeof content === "string" ? [] : content)
      if (part.type === "tool-call") calls.push(part);
      else if (part.type === "tool-result") answered.add(part.toolCallId);
  return calls.filter((call) => !answered.has(call.toolCallId));
}

export const resultOf = ({ toolCallId, toolName }: ToolCallPart, ok: boolean, value: string) => ({
  type: "tool-result" as const,
  toolCallId,
  toolName,
  output: { type: ok ? ("text" as const) : ("error-text" as const), value },
});

/** A call without a result makes a conversation unusable: every provider refuses it. This closes what a stop, a limit or
 * a crash left open. */
export function closeCalls(messages: ModelMessage[]): ToolModelMessage[] {
  const open = openCalls(messages);
  return open.length
    ? [{ role: "tool", content: open.map((call) => resultOf(call, false, "Stopped before it finished")) }]
    : [];
}
