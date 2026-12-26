// A project in a real sandbox: git, rights and names of files are different there than on a laptop. It needs a runner,
// see src/server/sandbox.docker.test.ts.
import { expect, test } from "bun:test";
import { onOwn } from "../../server/sandbox.server.ts";
import { tarOf } from "../../server/tar.server.ts";
import { changesIn, diffIn, fill, isReady, sumOf } from "./project.server.ts";

const { BOX_URL: url, BOX_KEY: key = "" } = process.env;

test.skipIf(!url)(
  "changes from one sandbox are the same in the next one",
  async () => {
    const [name, next] = [`build-${crypto.randomUUID()}`, `check-${crypto.randomUUID()}`];
    const [box, fresh] = [onOwn(url!, key, name), onOwn(url!, key, next)];
    const tar = tarOf([
      { path: "ada-ink-1/.gitignore", content: "out\n" },
      { path: "ada-ink-1/src/a.txt", content: "one\n" },
      { path: "ada-ink-1/old name.txt", content: "old\n" },
      { path: "ada-ink-1/d/e/x", content: "x\n" },
    ]);
    try {
      expect(await isReady(box)).toBe(false);
      await fill(box, tar, []);
      expect(await isReady(box)).toBe(true);
      const run =
        "echo two >> src/a.txt && rm -r 'old name.txt' d && echo y > d && echo x > out && printf '\\377' > 'ø.bin' && mkdir .shots && echo x > .shots/a.png && echo hi > run.sh && chmod +x run.sh";
      const ref = await box.start(run, { seconds: 20 });
      while ((await box.look(ref)).code === undefined) await Bun.sleep(100);
      const changes = await changesIn(box);
      expect(changes.map(({ path, mode, content }) => [path, mode, content === null])).toEqual([
        ["d", "100644", false],
        ["d/e/x", "100644", true],
        ["old name.txt", "100644", true],
        ["run.sh", "100755", false],
        ["src/a.txt", "100644", false],
        ["ø.bin", "100644", false],
      ]);
      await fill(fresh, tar, changes);
      expect(sumOf(await changesIn(fresh))).toBe(sumOf(changes));
      expect(await diffIn(fresh)).toContain("+two");
    } finally {
      await Promise.all([box.remove(), fresh.remove()]);
    }
  },
  60_000,
);
