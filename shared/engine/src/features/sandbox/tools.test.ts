import { afterAll, beforeEach, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { boxes, BOX_KEY } from "../../../scripts/boxes.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { onOwn } from "../../server/sandbox.server.ts";
import { scripted, type Line } from "../../server/scripted.server.ts";
import { onlyPeople } from "../account/people.ts";
import type { Model } from "../chat/model.ts";
import { ask, readEntries, readTurns } from "../chat/store.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { claim, stop, toDo } from "../runs/store.server.ts";
import { operations } from "../runs/tables.server.ts";
import { work } from "../runs/work.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import { lookAll, plain } from "./store.server.ts";
import { commands } from "./tables.server.ts";
import { toolsFor } from "./tools.server.ts";

const runner = boxes();
afterAll(() => runner.stop());
const open = (name: string) => onOwn(runner.url, BOX_KEY, name);
const tools = toolsFor(({ threadId }) => Promise.resolve(`chat-${threadId}`), { boxes: open, patience: 1 });

let db: Db;
beforeEach(async () => {
  db = await openPglite("memory");
  await onlyPeople(db, "ada");
  runner.started.length = 0;
});

const model = (lines: Line[]): Model => ({
  id: "m",
  name: "M",
  // Which line is next, it reads from the conversation: another server goes on where the first one stopped.
  model: scripted(({ prompt }) => {
    const since = prompt.slice(prompt.findLastIndex((m) => m.role === "user"));
    return lines[since.filter((m) => m.role === "assistant").length] ?? { say: "Fine." };
  }),
  price: { input: 1, cached: 1, written: 1, output: 1 },
  output: 100,
  window: 100_000,
});
const call = (name: string, input: object): Line => ({ use: [{ name, input }] });
async function question() {
  const [id, threadId] = [crypto.randomUUID(), crypto.randomUUID()];
  await ask(db, "ada", { id, threadId, text: "Work", model: "m", instructions: "Be brief" });
  return { id, threadId };
}
const setup = (lines: Line[]) => {
  const m = model(lines);
  return () => ({ model: m, tools, limits: [{ key: "ada", most: 100 * DOLLAR }] });
};
const results = async (threadId: string) =>
  (await readEntries(db, threadId)).flatMap(({ message }) =>
    message.role === "tool" ? message.content.map((part) => (part as { output: { value: string } }).output.value) : [],
  );
const look = (now = new Date()) => lookAll(db, plain, { boxes: open, now });

test("files go in, commands run on them, and what comes back counts as the words of strangers", async () => {
  const { id, threadId } = await question();
  const lines = [
    call("write_files", { files: [{ path: "src/a.txt", content: "one\ntwo\nthree\n" }] }),
    call("change_file", { path: "src/a.txt", old: "two", new: "$& zwei" }),
    call("run_command", { command: "cat src/a.txt; exit 3" }),
    call("open_file", { path: "src/a.txt", line: 3 }),
    call("open_file", { path: "gone.txt" }),
    call("run_command", { command: "printf 'a\\000' > zero" }),
    call("open_file", { path: "zero" }),
    call("change_file", { path: "src/a.txt", old: "e", new: "E" }),
  ];
  expect(await work(db, id, setup(lines))).toBe("done");
  expect(await results(threadId)).toEqual([
    '{"written":["src/a.txt"]}',
    '{"changed":"src/a.txt"}',
    '{"code":3,"output":"one\\n$& zwei\\nthree\\n"}',
    "three\n",
    "There is no file gone.txt",
    '{"code":0,"output":""}',
    "zero is not a text",
    "`old` is there 4 times. Take more lines around it",
  ]);
  const [thread] = await db.select().from(threads);
  expect(thread!.strangers).toBe(true);
  expect(await db.select().from(commands)).toEqual([]);
});

test("Windows line ends, one endless line and a long output don't lead anywhere wrong", async () => {
  const { id, threadId } = await question();
  const lines = [
    call("write_files", {
      files: [
        { path: "a.txt", content: "one\r\ntwo\r\nthree\r\n" },
        { path: "b.json", content: "x".repeat(30_000) },
      ],
    }),
    call("change_file", { path: "a.txt", old: "one\ntwo", new: "1\n2" }),
    call("open_file", { path: "a.txt" }),
    call("open_file", { path: "b.json" }),
    call("run_command", { command: "echo first error; seq 1 9000; echo the end" }),
  ];
  expect(await work(db, id, setup(lines))).toBe("done");
  const [, , text, endless, output] = await results(threadId);
  expect(text).toBe("1\r\n2\r\nthree\r\n");
  expect(endless).toContain("Line 1 goes on");
  expect(output).toContain("first error");
  expect(output).toContain("the end");
  expect(output!.length).toBeLessThan(20_000);
});

test("a program that can be started stays one, whoever writes it", async () => {
  const { id, threadId } = await question();
  const lines = [
    call("write_files", { files: [{ path: "a b.sh", content: "echo 1\n" }] }),
    call("run_command", { command: "chmod +x 'a b.sh'" }),
    call("change_file", { path: "a b.sh", old: "1", new: "2" }),
    call("run_command", { command: "'./a b.sh'" }),
    call("write_files", { files: [{ path: "a b.sh", content: "echo 3\n" }] }),
    call("run_command", { command: "'./a b.sh'" }),
  ];
  expect(await work(db, id, setup(lines))).toBe("done");
  const all = await results(threadId);
  expect([all[3], all[5]]).toEqual(['{"code":0,"output":"2\\n"}', '{"code":0,"output":"3\\n"}']);
});

test("no path leads out of the folder or into its history", async () => {
  const { id, threadId } = await question();
  const paths = ["../x", "/etc/passwd", "a/../../x", ".git/config", "a/.git/hooks/pre-commit", "a//b", "a/"];
  await work(db, id, setup([{ use: paths.map((path) => ({ name: "open_file", input: { path } })) }]));
  for (const result of await results(threadId)) expect(result).toContain("A path inside the folder");
});

test("the network is closed unless the model asks for it, and then the two of three rule holds", async () => {
  const { id, threadId } = await question();
  const twice = {
    use: [
      { name: "run_command", input: { command: "true" } },
      { name: "run_command", input: { command: "true", network: true } },
    ],
  };
  await work(db, id, setup([twice]));
  expect(runner.started.map((one) => String(one.open)).toSorted()).toEqual(["false", "true"]);

  await db.update(threads).set({ private: true }).where(eq(threads.id, threadId));
  const second = crypto.randomUUID();
  await ask(db, "ada", { id: second, threadId, text: "Again", model: "m", instructions: "" });
  expect(await work(db, second, setup([twice]))).toBe("waiting");
  expect(runner.started).toHaveLength(3);
});

test("an answer sleeps while a long command runs, and a dead server changes nothing", async () => {
  const { id, threadId } = await question();
  const lines = [call("run_command", { command: "while [ ! -e go ]; do sleep 0.05; done; echo there" })];
  const working = work(db, id, setup(lines));
  while (!(await db.select().from(commands)).length) await Bun.sleep(20);
  // The answer has a server, so the clock leaves the command to it.
  expect(await look()).toBe(false);
  // Another server takes over, as if the first one had died. It waits for the same command.
  await db
    .update(runs)
    .set({ until: new Date(0) })
    .where(eq(runs.id, id));
  const status = await Promise.any([
    work(db, id, setup(lines)),
    working.then((s) => (s === "away" ? s : Promise.reject(new Error("The first one had it")))),
  ]);
  expect(status).toBe("away");
  expect(runner.started).toHaveLength(1);
  expect(await look()).toBe(true);
  expect(await toDo(db, 5)).toEqual([]);

  await open(`chat-${threadId}`).write([{ path: "go", content: "" }]);
  // Two clocks at once make one result.
  while ((await Promise.all([look(), look()])).includes(true)) await Bun.sleep(20);
  expect(await toDo(db, 5)).toEqual([id]);
  expect(await work(db, id, setup(lines))).toBe("done");
  expect(await results(threadId)).toEqual(['{"code":0,"output":"there\\n"}']);
  const { turns } = (await readTurns(db, "ada", threadId))!;
  expect(turns[0]!.status).toBe("done");
}, 60_000);

/** An answer that sleeps for a command, without the wait before it. */
async function sleeping(command: string) {
  const { id, threadId } = await question();
  await work(db, id, setup([call("run_command", { command })]));
  return { id, threadId };
}

const gone = () => ({ ...open("x"), look: () => Promise.reject(new Error("The sandbox is gone")) });
const later = (minutes: number) => new Date(Date.now() + minutes * 60_000);

test("a stop ends the command, and one that is never heard of again doesn't hold the answer", async () => {
  const { id } = await sleeping("sleep 60");
  await stop(db, "ada", id);
  expect(runner.running()).toBe(1);
  expect(await look()).toBe(false);
  expect(await db.select().from(commands)).toEqual([]);
  await Bun.sleep(100);
  expect(runner.running()).toBe(0);

  const { id: lost, threadId } = await sleeping("sleep 60");
  await db.update(commands).set({ ref: "nobody", box: "chat-nobody" });
  expect(await lookAll(db, plain, { boxes: gone, now: later(5) })).toBe(true);
  expect(await lookAll(db, plain, { boxes: gone, now: later(12) })).toBe(false);
  expect(await claim(db, lost)).toBeDefined();
  const [op] = await db.select().from(operations).where(eq(operations.runId, lost));
  expect(op!.result).toContain("doesn't answer");
  expect(threadId).toBeTruthy();
}, 60_000);
