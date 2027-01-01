import { afterEach, beforeAll, expect, test } from "bun:test";
import type { Db } from "../server/db.server.ts";
import { openPglite } from "../server/pglite.server.ts";
import { user } from "./account/tables.server.ts";
import { tell } from "./chat/instructions.ts";
import { threads } from "./chat/tables.server.ts";
import { isOn, type PartName, parts } from "./parts.ts";
import { begin } from "./runs/begin.server.ts";
import { toolsOf } from "./runs/tools.server.ts";

const names = Object.keys(parts) as PartName[];
const threadId = crypto.randomUUID();
let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
  await db.insert(threads).values({ id: threadId, userId: "ada", title: "", model: "scripted", instructions: tell() });
});
afterEach(() => {
  for (const name of names) parts[name] = true;
});

/** The tools that the instructions name. */
const named = (all: string[]) => all.filter((tool) => new RegExp(`\\b${tool}\\b`).test(tell()));

test("without a part its tools are gone, and the model isn't told of any that isn't there", async () => {
  const all = Object.keys(await toolsOf(db, "ada"));
  for (const name of names) {
    if (name === "connections") continue;
    parts[name] = false;
    const left = Object.keys(await toolsOf(db, "ada"));
    expect([name, left.length < all.length]).toEqual([name, true]);
    expect([name, named(all).filter((tool) => !left.includes(tool))]).toEqual([name, []]);
    // What it knows before it answers comes as the result of a tool, so that one has to be there.
    const given = await db.transaction((tx) => begin(tx, { userId: "ada", threadId }));
    expect(given.map(({ tool }) => tool).filter((tool) => !left.includes(tool))).toEqual([]);
    parts[name] = true;
  }
});

test("with all of them gone it still answers, looks into files and the web", async () => {
  for (const name of names) parts[name] = false;
  expect(Object.keys(await toolsOf(db, "ada"))).toContain("search_files");
  expect(tell()).toContain("search_files");
  expect(["memory", "plans", "team", "artifacts", "runs", "builds"].map(isOn)).toEqual([
    false,
    false,
    false,
    false,
    true,
    true,
  ]);
});
