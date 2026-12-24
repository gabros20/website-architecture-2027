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
 * a crash left open. What did happen is known, and the model hears it. */
export function closeCalls(
  messages: ModelMessage[],
  operations: { callId: string; status: string; result: string | null }[] = [],
): ToolModelMessage[] {
  const open = openCalls(messages);
  const close = (call: ToolCallPart) => {
    const known = operations.find((op) => op.callId === call.toolCallId);
    return resultOf(call, known?.status === "done", known?.result ?? "Stopped before it finished");
  };
  return open.length ? [{ role: "tool", content: open.map(close) }] : [];
}
