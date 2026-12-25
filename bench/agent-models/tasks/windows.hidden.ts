// src/features/sandbox/zz-hidden.test.ts
import { afterAll, expect, test } from "bun:test";
import { boxes, BOX_KEY } from "../../../scripts/boxes.ts";
import { onOwn } from "../../server/sandbox.server.ts";
import { toolsFor } from "./tools.server.ts";

const runner = boxes();
afterAll(() => runner.stop());
const open = (name: string) => onOwn(runner.url, BOX_KEY, name);
const setup = () => {
  const name = `box-${crypto.randomUUID().slice(0, 8)}`;
  const tools = toolsFor(() => Promise.resolve(name), { boxes: open, patience: 5 });
  const use = (tool: string, input: object) => tools[tool]!.run(input as never, { threadId: name, userId: "ada", signal: new AbortController().signal } as never) as Promise<unknown>;
  const sh = async (command: string) => {
    const ref = await open(name).start(command, { seconds: 20 });
    for (;;) {
      const look = await open(name).look(ref);
      if (look.code !== undefined) return `${look.code} ${look.out}`;
      await Bun.sleep(30);
    }
  };
  const text = async (path: string) => new TextDecoder().decode((await open(name).read(path))!);
  return { use, sh, text };
};

test("lines from Windows are found and stay as they are", async () => {
  const { use, text } = setup();
  await use("write_files", { files: [{ path: "a.txt", content: "one\r\ntwo\r\nthree\r\n" }] });
  await use("change_file", { path: "a.txt", old: "one\ntwo", new: "1\n2\n2b" });
  expect(await text("a.txt")).toBe("1\r\n2\r\n2b\r\nthree\r\n");
});
test("one line in such a file, with several new ones", async () => {
  const { use, text } = setup();
  await use("write_files", { files: [{ path: "a.txt", content: "one\r\ntwo\r\n" }] });
  await use("change_file", { path: "a.txt", old: "two", new: "2\n3" });
  expect(await text("a.txt")).toBe("one\r\n2\r\n3\r\n");
});
test("a model that writes the ends itself, and dollar signs", async () => {
  const { use, text } = setup();
  await use("write_files", { files: [{ path: "a.txt", content: "one\r\ntwo\r\n" }] });
  await use("change_file", { path: "a.txt", old: "one\r\ntwo", new: "$& $1\r\n2" });
  expect(await text("a.txt")).toBe("$& $1\r\n2\r\n");
});
test("a file of our own kind gets no other ends, and twice is still twice", async () => {
  const { use, text } = setup();
  await use("write_files", { files: [{ path: "b.txt", content: "one\ntwo\n" }, { path: "c.txt", content: "a\r\nb\r\na\r\nb\r\n" }] });
  await use("change_file", { path: "b.txt", old: "one\ntwo", new: "1\n2" });
  expect(await text("b.txt")).toBe("1\n2\n");
  expect(use("change_file", { path: "c.txt", old: "a\nb", new: "x" })).rejects.toThrow("2 times");
});
test("a script can be started after a change and after it was written anew", async () => {
  const { use, sh } = setup();
  await use("write_files", { files: [{ path: "run me.sh", content: "echo 1\n" }, { path: "plain.txt", content: "x" }] });
  expect(await sh("chmod 755 'run me.sh' && test ! -x plain.txt")).toStartWith("0");
  await use("change_file", { path: "run me.sh", old: "1", new: "2" });
  expect(await sh("'./run me.sh'")).toBe("0 2\n");
  await use("write_files", { files: [{ path: "run me.sh", content: "echo 3\n" }, { path: "plain.txt", content: "y" }, { path: "new.txt", content: "z" }] });
  expect(await sh("'./run me.sh'")).toBe("0 3\n");
  expect(await sh("test ! -x plain.txt && test ! -x new.txt")).toStartWith("0");
});
