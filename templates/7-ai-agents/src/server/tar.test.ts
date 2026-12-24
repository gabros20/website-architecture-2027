import { afterAll, expect, test } from "bun:test";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { tarOf } from "./tar.server.ts";

const folder = await mkdtemp(join(tmpdir(), "tar-"));
afterAll(() => rm(folder, { recursive: true }));

test("the tar of this machine unpacks it, with long names, bytes and rights", async () => {
  const long = `${"folder/".repeat(20)}árvíztűrő.txt`;
  const bytes = new Uint8Array(1500).map((_, i) => i % 256);
  const files = [
    { path: "a.txt", content: "Hi" },
    { path: long, content: "Tükörfúrógép" },
    { path: "bin/run.sh", content: "echo", mode: 0o755 },
    { path: "bytes", content: bytes },
    { path: "empty", content: "" },
  ];
  const tar = Bun.spawn(["tar", "xf", "-", "-C", folder], { stdin: tarOf(files) });
  expect(await tar.exited).toBe(0);
  for (const { path, content } of files)
    expect(Buffer.from(await Bun.file(join(folder, path)).bytes())).toEqual(Buffer.from(content as string));
  expect((await stat(join(folder, "bin/run.sh"))).mode & 0o777).toBe(0o755);
});

test("no path leads out of the folder", () => {
  for (const path of ["../x", "a/../../x", "/etc/passwd", "a//b", ""])
    expect(() => tarOf([{ path, content: "" }])).toThrow();
});
