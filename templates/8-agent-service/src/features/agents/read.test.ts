import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readAgents } from "./read.server.ts";

const root = mkdtempSync(join(tmpdir(), "agents-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

let count = 0;
/** Reads a folder with these files in it. */
async function read(files: Record<string, string>) {
  const dir = join(root, String(count++));
  for (const [path, text] of Object.entries(files)) await Bun.write(join(dir, path), text);
  return readAgents(dir, ["small", "large"]);
}
const agent = (front: string, words = "Do it.") => `---\n${front}\n---\n${words}\n`;
const why = (files: Record<string, string>) =>
  read(files).then(
    () => "no mistake",
    (error: unknown) => (error instanceof Error ? error.message : ""),
  );
const good = "export default { about: 'Does it', input: { safeParse() {} }, run() {} };";

test("one text file is an agent, and its folder is its name", async () => {
  const agents = await read({ "helper/agent.md": agent("about: Helps") });
  expect(agents.get("helper")).toMatchObject({
    name: "helper",
    instructions: "Do it.",
    tools: [],
    dollars: 1,
    steps: 30,
  });
});

test("a tool in its folder and one that all may have", async () => {
  const files = { "a/agent.md": agent("about: A\ntools: [act, open_page]"), "a/tools/act.ts": good };
  expect(Object.keys((await read(files)).get("a")!.has)).toEqual(["act", "open_page"]);
});

test("every change in a folder gives another version, and nothing else does", async () => {
  const files = { "a/agent.md": agent("about: A\ntools: [act]"), "a/tools/act.ts": good };
  const version = async (more: Record<string, string>) => (await read({ ...files, ...more })).get("a")!.version;
  const first = await version({});
  expect(await version({ "b/agent.md": agent("about: B") })).toBe(first);
  expect(await version({ "a/tools/act.ts": `${good}// new` })).not.toBe(first);
  expect(await version({ "a/agent.md": agent("about: A\ntools: [act]", "Do more.") })).not.toBe(first);
});

test("a mistake names the file and the reason", async () => {
  for (const [files, reason] of [
    [{ "a/agent.md": "Do it." }, "about:"],
    [{ "a/agent.md": agent("about: A", "") }, "what it does"],
    [{ "a/agent.md": agent("about: A\ndollar: 5") }, "dollar"],
    [{ "a/agent.md": agent("about: A\ndollars: -5") }, "dollars"],
    [{ "a/agent.md": agent("about: [") }, "can't be read"],
    [{ "a/agent.md": agent("about: A\nmodel: huge") }, 'no model "huge" here. There is small, large'],
    [{ "a/agent.md": agent("about: A\ntools: [open_pgae]") }, 'no tool "open_pgae". There is open_page'],
    [{ "a/agent.md": agent("about: A\ntools: [constructor]") }, 'no tool "constructor"'],
    [{ "a/agent.md": agent("about: A"), "a/tools/act.ts": good }, "doesn't name it"],
    [{ "a/agent.md": agent("about: A\ntools: [act]"), "a/tools/act.ts": "export const x = 1;" }, "export default tool"],
    [{ "a/notes.md": "Notes" }, "this file is missing"],
    [{ "Big One/agent.md": agent("about: A") }, "small letters"],
    [{ "README.md": "Notes" }, "there is no agent"],
  ] as [Record<string, string>, string][])
    expect(await why(files)).toContain(reason);
});
