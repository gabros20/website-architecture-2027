import { beforeAll, beforeEach, expect, test } from "bun:test";
import type { LanguageModelV4CallOptions } from "@ai-sdk/provider";
import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { scripted, type Line } from "../../server/scripted.server.ts";
import { user } from "../account/tables.server.ts";
import { ask } from "../chat/store.server.ts";
import { threads } from "../chat/tables.server.ts";
import { begin } from "../runs/begin.server.ts";
import { work } from "../runs/work.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { acceptSkill, deleteSkill, draftSkill, listSkills, offered, readActive, saveSkill } from "./store.server.ts";
import { skillTools } from "./tools.server.ts";

let db: Db;
let seen: LanguageModelV4CallOptions[] = [];
beforeAll(async () => {
  db = await openPglite("memory");
});
beforeEach(async () => {
  await db.delete(user);
  for (const id of ["ada", "bob"]) await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
});

const price = { input: 2, cached: 0.1, written: 2.5, output: 10 };
async function talk(threadId: string, text: string, ...lines: Line[]) {
  seen = [];
  const asked = await ask(db, "ada", {
    id: crypto.randomUUID(),
    threadId,
    text,
    model: "m",
    instructions: "Be brief.",
  });
  if (typeof asked === "string") throw new Error(asked);
  const next = (request: LanguageModelV4CallOptions) => {
    seen.push(request);
    return lines[seen.length - 1] ?? { say: "All right." };
  };
  const model = { id: "m", name: "", model: scripted(next), price, output: 100, window: 100_000 };
  expect(
    await work(db, asked.run.id, () => ({ model, tools: skillTools, limits: [{ key: "x", most: DOLLAR }], begin })),
  ).toBe("done");
}
const sent = (call: number) => JSON.stringify(seen[call]!.prompt);
const ink = { name: "ink-order", description: "Orders ink.", text: "1. Count the bottles." };
const use = (name: string): Line => ({ use: [{ name: "use_skill", input: { name } }] });
const names = async () => (await listSkills(db, "ada")).map((s) => [s.name, s.state, s.text]);

test("the model sees what a skill is for, and its steps when it asks", async () => {
  await saveSkill(db, "ada", ink);
  const thread = crypto.randomUUID();
  await talk(thread, "Order ink", use("ink-order"));
  expect(sent(0)).toContain("Orders ink.");
  expect(sent(0)).not.toContain("Count the bottles");
  expect(sent(1)).toContain("Count the bottles");
  // Once is enough, until it changes.
  await talk(thread, "Thanks");
  expect(sent(0).split("Orders ink.")).toHaveLength(2);
  await saveSkill(db, "ada", { ...ink, description: "Orders ink and paper." });
  await talk(thread, "Order more");
  expect(sent(0)).toContain("Orders ink and paper.");
});

test("what the assistant writes is a draft that it can't use", async () => {
  const thread = crypto.randomUUID();
  const line: Line = { use: [{ name: "save_skill", input: ink }] };
  await talk(thread, "Make this a skill", line, use("ink-order"));
  expect(await names()).toEqual([["ink-order", "draft", ink.text]]);
  expect(sent(2)).toContain("There is no such skill");
  await talk(crypto.randomUUID(), "Order ink");
  expect(sent(0)).not.toContain("Orders ink.");

  const [draft] = await listSkills(db, "ada");
  await acceptSkill(db, "bob", draft!.id);
  expect((await names())[0]![1]).toBe("draft");
  await acceptSkill(db, "ada", draft!.id);
  expect(await readActive(db, "ada", "ink-order")).toBe(ink.text);
});

test("a change of a skill waits as well, and then takes its place", async () => {
  await saveSkill(db, "ada", ink);
  await talk(crypto.randomUUID(), "Count twice", {
    use: [{ name: "save_skill", input: { ...ink, text: "Count twice." } }],
  });
  expect(await readActive(db, "ada", "ink-order")).toBe(ink.text);
  const draft = (await listSkills(db, "ada")).find((s) => s.state === "draft")!;
  await acceptSkill(db, "ada", draft.id);
  expect(await names()).toEqual([["ink-order", "active", "Count twice."]]);
  // Twice does no harm.
  await acceptSkill(db, "ada", draft.id);
  expect(await names()).toHaveLength(1);
});

test("a draft says when the assistant had read text of strangers before", async () => {
  const thread = crypto.randomUUID();
  await talk(thread, "Hello");
  const by = { userId: "ada", threadId: thread };
  await draftSkill(db, { ...by, call: "1" }, ink);
  // The newest comes first, and two within one millisecond are equally new.
  await Bun.sleep(2);
  await db.update(threads).set({ strangers: true }).where(eq(threads.id, thread));
  await draftSkill(db, { ...by, call: "2" }, ink);
  // The same call after a crash.
  await draftSkill(db, { ...by, call: "2" }, ink);
  expect((await listSkills(db, "ada")).map((s) => s.strangers)).toEqual([true, false]);
});

test("nobody reaches the skills of somebody else", async () => {
  await saveSkill(db, "ada", ink);
  const [{ id } = { id: "" }] = await listSkills(db, "ada");
  await deleteSkill(db, "bob", id);
  await saveSkill(db, "bob", { ...ink, text: "Mine." }, id);
  expect(await names()).toEqual([["ink-order", "active", ink.text]]);
  expect(await readActive(db, "bob", "ink-order")).toBe("Mine.");
  await deleteSkill(db, "ada", id);
  expect(await offered(db, "ada")).toEqual([]);
  expect(await offered(db, "bob")).toHaveLength(1);
});
