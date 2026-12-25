import { expect, test } from "bun:test";
import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { ownIds, portable } from "./ids.ts";
import { storable, visible } from "../../lib/storable.ts";

test("an id that is missing or was there before becomes a new one, in every part of its call", async () => {
  const parts: LanguageModelV4StreamPart[] = ["old", "new", "new"].flatMap((id): LanguageModelV4StreamPart[] => [
    { type: "tool-input-start", id, toolName: "find" },
    { type: "tool-input-end", id },
    { type: "tool-call", toolCallId: id, toolName: "find", input: "{}" },
  ]);
  const stream = new ReadableStream<LanguageModelV4StreamPart>({
    start(into) {
      for (const part of parts) into.enqueue(part);
      into.close();
    },
  });
  const ids: string[] = [];
  for await (const part of stream.pipeThrough(ownIds(new Set(["old"]))))
    ids.push(part.type === "tool-call" ? part.toolCallId : (part as { id: string }).id);
  const [first, second, third] = [ids.slice(0, 3), ids.slice(3, 6), ids.slice(6)];
  for (const call of [first, second, third]) expect(new Set(call).size).toBe(1);
  expect(first[0]).not.toBe("old");
  expect(second[0]).toBe("new");
  expect(new Set(ids).size).toBe(3);
});

test("ids go to every provider, and the same one always gives the same", () => {
  expect(portable("functions.find:0|x")).toBe("functions_find_0_x");
  expect(portable("a".repeat(100))).toHaveLength(64);
});

test("texts can be saved, and what a person reads is all there is", () => {
  expect(storable("a\0b\ud83d")).toBe("ab\ufffd");
  expect(visible("Be\u200b kind\u{e0041}\u202e\n👩\u200d💻 ❤\ufe0f")).toBe("Be kind\n👩\u200d💻 ❤\ufe0f");
});
