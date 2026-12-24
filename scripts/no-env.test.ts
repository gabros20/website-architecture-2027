import { afterAll, expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "no-env-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test("a test and what it starts see nothing of .env, also behind bun run and ci", async () => {
  const shared = join(import.meta.dirname, "../shared");
  mkdirSync(join(dir, "scripts"));
  for (const file of ["bunfig.toml", "scripts/no-env.ts", "scripts/ci.ts"]) cpSync(join(shared, file), join(dir, file));
  writeFileSync(join(dir, ".env"), "# A key\nMODEL_KEY=real\nexport OTHER_KEY = 'real'\nEMPTY=\n");
  writeFileSync(join(dir, ".env.example"), "NOT_READ=\n");
  writeFileSync(join(dir, "child.ts"), "console.log(process.env.MODEL_KEY + '|' + process.env.OTHER_KEY);");
  writeFileSync(
    join(dir, "some.test.ts"),
    `import { expect, test } from "bun:test";
    test("nothing", async () => {
      expect([process.env.MODEL_KEY, process.env.OTHER_KEY, process.env.NOT_READ]).toEqual(["", "", "kept"]);
      const child = Bun.spawnSync([process.execPath, "child.ts"], { env: process.env });
      expect(child.stdout.toString()).toBe("|\\n");
    });`,
  );
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ scripts: { unit: "bun test --parallel", ci: "bun scripts/ci.ts" }, config: { ci: [["unit"]] } }),
  );
  for (const args of [["test"], ["run", "unit"], ["run", "ci"]]) {
    const run = Bun.spawn([process.execPath, ...args], {
      cwd: dir,
      env: { PATH: process.env.PATH!, NOT_READ: "kept" },
      stdout: "pipe",
      stderr: "pipe",
    });
    const said = (await new Response(run.stdout).text()) + (await new Response(run.stderr).text());
    expect([args.join(" "), await run.exited, said]).toEqual([args.join(" "), 0, expect.any(String)]);
  }
}, 20_000);
