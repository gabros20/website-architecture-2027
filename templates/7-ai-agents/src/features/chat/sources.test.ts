import { beforeAll, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { scripted } from "../../server/scripted.server.ts";
import { user } from "../account/tables.server.ts";
import { addFile, namesOf } from "../files/store.server.ts";
import { fileTools } from "../files/tools.server.ts";
import { work } from "../runs/work.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import type { Part } from "./part.ts";
import { quoted, sourcesIn, splitCites, type Source } from "./sources.ts";
import { ask, readEntries, readTurns } from "./store.server.ts";

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
});

test("finds the numbers in a text, and nothing that only looks like one", () => {
  expect(splitCites("Four euros [12, 13]. Or [x] and [14][15].")).toEqual([
    "Four euros ",
    [12, 13],
    ". Or [x] and ",
    [14],
    "",
    [15],
    ".",
  ]);
  const known = new Map([13, 14].map((n) => [n, { n } as Source]));
  expect(quoted("a [14] b [99] c [13, 14]", known).map((s) => s.n)).toEqual([14, 13]);
});

test("a result without sources, or a broken one, has none", () => {
  for (const text of ["", "Nothing found.", '{"sources":[]}', '{"sources":[{"source":1', '{"other":1}'])
    expect(sourcesIn(true, text)).toEqual({});
  expect(sourcesIn(false, '{"sources":[{"source":1}]}')).toEqual({});
});

test("the page shows the same while an answer is made and after a reload", async () => {
  const [file, threadId] = [crypto.randomUUID(), crypto.randomUUID()];
  await addFile(db, "ada", { id: file, name: "prices.txt", pages: ["Hello.", "Ink costs 4 euros."] });
  const files = await namesOf(db, "ada", [file, crypto.randomUUID()]);
  const asked = await ask(db, "ada", {
    id: crypto.randomUUID(),
    threadId,
    text: "What does ink cost?",
    files,
    model: "scripted",
    instructions: "",
  });
  if (typeof asked === "string") throw new Error(asked);
  const lines = [{ use: [{ name: "search_files", input: { query: "ink cost" } }] }, { say: "Four euros [2]." }];
  const heard: Part[] = [];
  const saw: string[] = [];
  const model = scripted(({ prompt }) => {
    saw.push(JSON.stringify(prompt));
    return lines[saw.length - 1]!;
  });
  const price = { input: 1, cached: 1, written: 1, output: 1 };
  const setup = () => ({
    tools: fileTools,
    model: { id: "scripted", name: "", model, price, output: 10, window: 100_000 },
    limits: [{ key: "x", most: DOLLAR }],
  });
  await work(db, asked.run.id, setup, { onPart: (part) => heard.push(part) });
  // The model knows which file came with the question. A file that isn't this person's is not named.
  expect(saw[0]).toContain("prices.txt");
  expect((await readEntries(db, threadId))[0]!.message.content).toHaveLength(2);

  const [turn] = (await readTurns(db, "ada", threadId))!.turns;
  expect(turn).toMatchObject({ question: "What does ink cost?", files: ["prices.txt"] });
  const live = heard.find((p) => p.type === "result");
  expect(live).toMatchObject({ ok: true, sources: [{ title: "prices.txt", page: 2, file, at: 1 }] });
  expect(turn!.parts.find((p) => p.type === "result")).toEqual(live);
});
