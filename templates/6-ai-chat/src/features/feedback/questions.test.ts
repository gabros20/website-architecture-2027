import { expect, test } from "bun:test";
import { openPglite } from "../../server/pglite.server.ts";
import type { Source } from "../chat/sources.ts";
import { papers, probes } from "./questions.ts";
import { tryProbe, wrongWith } from "./questions.server.ts";

/** The passages as the examples count them: one for each page. */
const known = new Map<number, Source>(
  papers
    .flatMap(({ name, pages }) => pages.map((_, at) => ({ title: name, page: at + 1, file: name, at })))
    .map((source, at) => [at + 1, { ...source, n: at + 1 }]),
);

test("there are twenty questions, each with a name of its own", () => {
  expect(new Set(probes().map(({ name }) => name)).size).toBe(20);
});

for (const probe of probes())
  test(`${probe.name}: the good answer passes and the bad one doesn't`, () => {
    expect(wrongWith(probe, probe.good, known)).toBeNull();
    expect(wrongWith(probe, probe.bad, known)).not.toBeNull();
  });

test("a number that no tool gave is a mistake, also in a right answer", () => {
  const [probe] = probes();
  expect(wrongWith(probe!, `${probe!.good} [99]`, known)).toContain("[99]");
});

test("a question goes the whole way: its own files, the tools, the answer and its price", async () => {
  // The model of a project without a key. It looks into the files and says what it found.
  const db = await openPglite("memory");
  const [probe] = probes();
  const { text, cost } = await tryProbe(db, { ...probe!, ask: ["shelf?"], says: [/shel/i], from: undefined });
  expect(text).not.toBe("");
  expect(cost).toBeGreaterThan(0);
});
