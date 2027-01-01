import { afterEach, expect, spyOn, test } from "bun:test";
import { register } from "./instrumentation.ts";

const { HOSTNAME, NEXT_RUNTIME } = process.env;
afterEach(() => {
  Object.assign(process.env, { HOSTNAME: HOSTNAME ?? "", NEXT_RUNTIME: NEXT_RUNTIME ?? "" });
});

test("a server that would call itself without end doesn't start", async () => {
  const log = spyOn(console, "error").mockImplementation(() => undefined);
  const exit = spyOn(process, "exit").mockImplementation((() => undefined) as never);
  process.env.NEXT_RUNTIME = "nodejs";
  for (const name of ["127.0.0.1", "::1"]) {
    process.env.HOSTNAME = name;
    await register();
  }
  expect(exit).toHaveBeenCalledTimes(2);
  expect(String(log.mock.calls[0])).toContain("Set HOSTNAME to localhost or 0.0.0.0");
  exit.mockClear();
  log.mockClear();
  for (const name of ["localhost", "0.0.0.0", "3f2a9c"]) {
    process.env.HOSTNAME = name;
    await register();
  }
  expect(String(log.mock.calls)).not.toContain("HOSTNAME");
  log.mockRestore();
  exit.mockRestore();
});
