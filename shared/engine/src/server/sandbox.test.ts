import { afterAll, expect, mock, test } from "bun:test";
import { toolsFor } from "../features/sandbox/tools.server.ts";
import { onOwn, onVercel } from "./sandbox.server.ts";

let full = 0;
let asked = 0;
const runner = Bun.serve({
  port: 0,
  fetch: () => (asked++, full-- > 0 ? new Response("All sandboxes are in use", { status: 503 }) : Response.json({})),
});
afterAll(() => runner.stop(true));
const file = [{ path: "a", content: "a" }];

test("when all sandboxes are in use it waits for one, but not for ever", async () => {
  full = 2;
  await onOwn(runner.url.origin, "key", "box").write(file);
  expect(asked).toBe(3);
  full = 1_000;
  await expect(onOwn(runner.url.origin, "key", "box", 0.1).write(file)).rejects.toThrow("All sandboxes are in use");
});

test("writing a file on Vercel leaves the network to the command that still runs", async () => {
  const seen: unknown[] = [];
  const done = { cmdId: "1", exitCode: 0, async *logs() {} };
  const sandbox = {
    runCommand: () => Promise.resolve(done),
    getCommand: () => Promise.resolve(done),
    writeFiles: () => Promise.resolve(),
    update: ({ networkPolicy }: { networkPolicy: unknown }) => Promise.resolve(void seen.push(networkPolicy)),
  };
  await mock.module("@vercel/sandbox", () => ({ Sandbox: { getOrCreate: () => Promise.resolve(sandbox) } }));
  await onVercel("one").start("bun install", { seconds: 60, open: true });
  const { write_files } = toolsFor(() => Promise.resolve("one"), { boxes: onVercel });
  await write_files!.run({ files: file }, { threadId: "one", userId: "ada" } as never);
  expect(seen).toHaveLength(1);
  // The next command says again what it may.
  await onVercel("one").start("bun test", { seconds: 60 });
  expect(seen[1]).toBe("deny-all");
});

test("what an install on Vercel leaves running has no network after it", async () => {
  const seen: unknown[] = [];
  let exitCode: number | null = null;
  const one = () => ({ cmdId: "7", exitCode, async *logs() {}, kill: () => Promise.resolve() });
  const ids: string[] = [];
  const sandbox = {
    runCommand: () => Promise.resolve(one()),
    getCommand: (id: string) => (ids.push(id), Promise.resolve(one())),
    update: ({ networkPolicy }: { networkPolicy: unknown }) => Promise.resolve(void seen.push(networkPolicy)),
  };
  await mock.module("@vercel/sandbox", () => ({ Sandbox: { getOrCreate: () => Promise.resolve(sandbox) } }));
  const ref = await onVercel("one").start("bun install", { seconds: 60, open: true });
  // Another server looks. It knows nothing but the number.
  await onVercel("one").look(ref);
  expect(seen).toHaveLength(1);
  exitCode = 0;
  await onVercel("one").look(ref);
  expect(seen[1]).toBe("deny-all");
  await onVercel("one").kill(ref);
  expect(seen[2]).toBe("deny-all");
  expect(ids).toEqual(["7", "7", "7"]);
  // One without the network leaves it as it is.
  await onVercel("one").look(await onVercel("one").start("bun test", { seconds: 60, isOurs: true }));
  expect(seen).toHaveLength(3);
});
