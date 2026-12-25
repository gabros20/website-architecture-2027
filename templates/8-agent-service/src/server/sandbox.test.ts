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
