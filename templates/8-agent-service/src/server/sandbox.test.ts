import { afterAll, expect, test } from "bun:test";
import { onOwn } from "./sandbox.server.ts";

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
