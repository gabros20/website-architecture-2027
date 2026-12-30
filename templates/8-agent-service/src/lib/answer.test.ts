import { expect, test } from "bun:test";
import { json } from "./answer.ts";

const read = (said: string) => json((value) => value)(said, "run", 1);

test("JSON is found in a fence, among words and alone", () => {
  expect(read('Here it is:\n```json\n{"a": [1]}\n```\nand {"b": 2}')).toEqual({ a: [1] });
  expect(read("```\n\n[1, 2]\n```")).toEqual([1, 2]);
  expect(read('It is {"a": "}"}, I think.')).toEqual({ a: "}" });
  expect(read("7")).toBe(7);
  // The answer was cut off inside its fence.
  expect(read('```json\n{"a": 1}')).toEqual({ a: 1 });
  for (const said of ["No idea", "} {", '{"a": ', "```json\nno\n```"]) expect(() => read(said)).toThrow("I need JSON");
});

test("an answer that somebody made long on purpose stops nobody", () => {
  const start = performance.now();
  for (const sign of ["[", "{[", "```\n", "```json\n\n", "\n"]) {
    const said = sign.repeat(100_000 / sign.length);
    expect(() => read(said)).toThrow();
    expect(() => read(`\`\`\`${said}`)).toThrow();
  }
  expect(performance.now() - start).toBeLessThan(1000);
});
