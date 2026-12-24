import { beforeAll, beforeEach, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { threads } from "../chat/tables.server.ts";
import { check, use } from "../chat/tool.server.ts";
import { policy } from "../runs/policy.ts";
import { csv, madeIn, tableOf, type Chart } from "./artifact.ts";
import { listArtifacts, readArtifact, removeArtifact } from "./store.server.ts";
import { artifacts, artifactVersions } from "./tables.server.ts";
import { artifactTools } from "./tools.server.ts";

const THREAD = "00000000-0000-4000-8000-000000000001";
let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
  for (const id of ["ada", "bob"]) await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
  await db.insert(threads).values({ id: THREAD, userId: "ada", title: "t", model: "m", instructions: "i" });
});
beforeEach(async () => {
  await db.delete(artifacts);
});

let calls = 0;
const call = (tool: string, input: unknown, userId = "ada", key = `call:${calls++}`) =>
  use(artifactTools, tool, input, { db, userId, threadId: THREAD, key, signal: new AbortController().signal });
const saved = async (tool: string, input: unknown, userId = "ada", key?: string) => {
  const { ok, text } = await call(tool, input, userId, key);
  if (!ok) throw new Error(text);
  return madeIn(tool, ok, text).made!;
};

test("a change makes a new version, and the old one stays", async () => {
  const { id, version } = await saved("save_text", { title: "Letter", text: "Dear Ada, ink costs $1." });
  expect(version).toBe(1);
  const next = await saved("edit_text", { artifact: id, edits: [{ old: "$1", new: "$& and $2" }] });
  expect(next).toEqual({ id, title: "Letter", kind: "text", version: 2 });
  expect(await readArtifact(db, "ada", id)).toMatchObject({ content: "Dear Ada, ink costs $& and $2.", newest: 2 });
  expect(await readArtifact(db, "ada", id, 1)).toMatchObject({ content: "Dear Ada, ink costs $1.", newest: 2 });
  expect(await saved("save_text", { artifact: id, title: "Note", text: "New" })).toMatchObject({ id, version: 3 });
  expect((await listArtifacts(db, "ada")).map((a) => [a.title, a.version])).toEqual([["Note", 3]]);
});

test("an edit that fits nowhere or twice changes nothing, and says so", async () => {
  const { id } = await saved("save_text", { title: "T", text: "ink ink" });
  expect((await call("edit_text", { artifact: id, edits: [{ old: "ink", new: "x" }] })).text).toStartWith(
    "Stands there more than once",
  );
  expect((await call("edit_text", { artifact: id, edits: [{ old: "pen", new: "x" }] })).text).toStartWith(
    "Not found: pen",
  );
  expect((await call("edit_page", { artifact: id, edits: [{ old: "ink ink", new: "x" }] })).text).toContain(
    "is a text",
  );
  expect(await readArtifact(db, "ada", id)).toMatchObject({ version: 1, content: "ink ink" });
});

test("a call that runs again after a crash finds its own work", async () => {
  const input = { title: "T", text: "one" };
  const twice = await Promise.all([1, 2].map(() => saved("save_text", input, "ada", "run:1")));
  expect(twice[0]).toEqual(twice[1]);
  expect(await db.select().from(artifacts)).toHaveLength(1);
  const edit = { artifact: twice[0]!.id, edits: [{ old: "one", new: "one one" }] };
  for (let i = 0; i < 2; i++) expect(await saved("edit_text", edit, "ada", "run:2")).toMatchObject({ version: 2 });
});

test("changes at the same time all count", async () => {
  const { id } = await saved("save_text", { title: "T", text: "a b c" });
  await Promise.all(
    ["a", "b", "c"].map((old) => saved("edit_text", { artifact: id, edits: [{ old, new: old.toUpperCase() }] })),
  );
  expect(await readArtifact(db, "ada", id)).toMatchObject({ content: "A B C", version: 4 });
});

test("nobody reaches what somebody else made", async () => {
  const { id } = await saved("save_text", { title: "T", text: "secret" });
  expect(await readArtifact(db, "bob", id)).toBeUndefined();
  expect(await listArtifacts(db, "bob")).toEqual([]);
  for (const [tool, input] of [
    ["read_artifact", { artifact: id }],
    ["save_text", { artifact: id, title: "T", text: "x" }],
    ["edit_text", { artifact: id, edits: [{ old: "secret", new: "x" }] }],
  ] as const)
    expect((await call(tool, input, "bob")).text).toContain("There is no such artifact");
  await removeArtifact(db, "bob", id);
  expect(await readArtifact(db, "ada", id)).toMatchObject({ content: "secret", version: 1 });
  await removeArtifact(db, "ada", id);
  expect(await db.select().from(artifactVersions)).toEqual([]);
});

test("it outlives its conversation", async () => {
  const [other] = await db
    .insert(threads)
    .values({ id: crypto.randomUUID(), userId: "ada", title: "", model: "", instructions: "" })
    .returning();
  const asker = { db, userId: "ada", threadId: other!.id, key: "x", signal: new AbortController().signal };
  const { text } = await use(artifactTools, "save_text", { title: "T", text: "x" }, asker);
  await db.delete(threads).where(eq(threads.id, other!.id));
  expect(await readArtifact(db, "ada", madeIn("save_text", true, text).made!.id)).toMatchObject({ threadId: null });
});

const chart: Chart = { type: "line", labels: ["Mon", "Tue"], series: [{ name: "Ink", values: [1, null] }] };
test("data that doesn't fit together is refused with a reason", async () => {
  expect(await saved("save_chart", { title: "C", ...chart })).toMatchObject({ kind: "chart" });
  expect((await call("save_chart", { title: "C", ...chart, labels: ["Mon"] })).text).toContain(
    "one value for each label",
  );
  expect((await call("save_table", { title: "T", columns: ["a", "b"], rows: [[1]] })).text).toContain(
    "one value for each column",
  );
  const seven = Array.from({ length: 7 }, (_, i) => ({ name: `${i}`, values: [1, 2] }));
  expect((await call("save_chart", { title: "C", ...chart, series: seven })).text).toStartWith("Wrong input");
});

test("a long one is read in parts", async () => {
  const text = "word ".repeat(8000);
  const { id } = await saved("save_text", { title: "T", text });
  let all = "";
  for (let from: number | undefined = 0; from !== undefined;) {
    const part = JSON.parse((await call("read_artifact", { artifact: id, from })).text) as {
      content: string;
      next?: number;
    };
    all += part.content;
    from = part.next;
  }
  expect(all).toBe(text);
});

test("a page asks first once a conversation has read strangers and private things, a text doesn't", () => {
  const seen = { strangers: true, private: true };
  const input = { title: "T", text: "x", html: "x" };
  for (const [name, answer] of [
    ["save_text", "run"],
    ["save_page", "ask"],
    ["edit_page", "ask"],
  ] as const) {
    const { sends, ...tool } = artifactTools[name]!;
    expect(policy({ ...tool, sends: sends as boolean | undefined }, seen, true)).toBe(answer);
    expect(policy({ ...tool, sends: sends as boolean | undefined }, { ...seen, private: false })).toBe("run");
  }
  expect(check(artifactTools, "save_page", input).tool).toBeDefined();
});

test("what was saved elsewhere counts as private and as a stranger's", () => {
  for (const name of ["list_artifacts", "read_artifact"])
    expect(artifactTools[name]!.gives).toEqual(["private", "strangers"]);
});

test("a table for a spreadsheet can't bring a formula with it", () => {
  expect(
    csv({
      columns: ["a", "b"],
      rows: [
        ['=cmd|"x"', -5],
        ["one, two", null],
        ["@x", "line\nline"],
      ],
    }),
  ).toBe(`a,b\r\n"'=cmd|""x""",-5\r\n"one, two",\r\n'@x,"line\nline"`);
  expect(tableOf(chart)).toEqual({
    columns: ["", "Ink"],
    rows: [
      ["Mon", 1],
      ["Tue", null],
    ],
  });
});

test("only our own tools can point to something made", () => {
  const text = JSON.stringify({ artifact: crypto.randomUUID(), title: "T", kind: "text", version: 1 });
  expect(madeIn("save_text", true, text).made).toBeDefined();
  expect(madeIn("notes_find", true, text)).toEqual({});
  expect(madeIn("save_text", false, text)).toEqual({});
  expect(madeIn("save_text", true, "nonsense")).toEqual({});
});
