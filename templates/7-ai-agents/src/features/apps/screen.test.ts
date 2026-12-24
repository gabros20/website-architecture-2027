import { expect, test } from "bun:test";
import type { Part } from "../chat/part.ts";
import { eventsOf } from "./screen.server.ts";

async function* sent(parts: Part[]) {
  for (const part of parts) yield await Promise.resolve(part);
}
/** The events in short: what was said, by message, and what was called. */
async function heard(parts: Part[], shown?: number) {
  const lines: string[] = [];
  for await (const event of eventsOf(sent(parts), "run", shown)) {
    const { type, messageId, delta, toolCallId, content } = event as Record<string, string>;
    if (type === "TEXT_MESSAGE_START") lines.push("say");
    if (type === "TEXT_MESSAGE_CONTENT") lines.push(`${messageId} +${delta}`);
    if (type === "TEXT_MESSAGE_END") lines.push("said");
    if (type === "TOOL_CALL_START") lines.push(`call ${toolCallId}`);
    if (type === "TOOL_CALL_RESULT") lines.push(`${content} ${toolCallId}`);
  }
  return lines;
}
const text = (words: string): Part => ({ type: "text", text: words });
const call = (id: string): Part => ({ type: "tool", id, name: "find", about: "ink" });
const result = (id: string, ok = true): Part => ({ type: "result", id, ok });
const end: Part = { type: "end", status: "done" };

test("words that belong together are one message, and only what is new goes out", async () => {
  expect(await heard([text("Let me "), text("look."), call("a"), result("a", false), text("Nothing."), end])).toEqual([
    "say",
    "run-0-0-0 +Let me ",
    "run-0-0-0 +look.",
    "said",
    "call a",
    "Failed a",
    "say",
    "run-1-0-1 +Nothing.",
    "said",
  ]);
});

test("when another server goes on, nothing is told twice and nothing is left out", async () => {
  const all: Part = { type: "all", parts: [text("Two things."), call("a"), result("a"), call("b")] };
  const before = [text("Two things."), call("a"), call("b")];
  expect(await heard([...before, all, result("b"), text("Found."), end])).toEqual([
    "say",
    "run-0-0-0 +Two things.",
    "said",
    "call a",
    "call b",
    "Done a",
    "Done b",
    "say",
    "run-2-0-1 +Found.",
    "said",
  ]);
});

test("words that were cut off begin again as a new message", async () => {
  expect(
    await heard([text("The ink is"), { type: "all", parts: [] }, text("It dries"), text(" slowly."), end]),
  ).toEqual(["say", "run-0-0-0 +The ink is", "said", "say", "run-0-0-1 +It dries", "run-0-0-1 + slowly.", "said"]);
});

test("after a yes comes what is new: all results, and no call or word a second time", async () => {
  const parts = [
    text("Both."),
    call("a"),
    result("a"),
    call("b"),
    result("b"),
    call("c"),
    result("c"),
    text("Sent."),
    end,
  ];
  expect(await heard([{ type: "all", parts }], 2)).toEqual([
    "Done a",
    "Done b",
    "call c",
    "Done c",
    "say",
    "run-3-0-0 +Sent.",
    "said",
  ]);
});

test("an app never gets what a tool found or what a yes is about", async () => {
  const secret = "The code is 4711";
  const source = { source: 1, title: secret, page: null, file: "x", at: 0 };
  const parts = [
    call("a"),
    { type: "result", id: "a", ok: true, sources: [source] },
    { type: "ask", id: "b", name: "mail_me", fields: [["text", secret]] },
    { type: "end", status: "waiting" },
  ] as unknown as Part[];
  const events: unknown[] = [];
  for await (const event of eventsOf(sent(parts), "run")) events.push(event);
  expect(events).toHaveLength(4);
  expect(JSON.stringify(events)).not.toContain("4711");
});
