import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** The database of `bun run preview`: empty and in memory. When there is a tests/e2e/seed.ts, a folder that it has
 * filled before the server opens it, for what no page can do. `done` takes the folder away again. */
export async function database(root: string) {
  const seed = join(root, "tests/e2e/seed.ts");
  if (!(await Bun.file(seed).exists())) return { url: "pglite:memory", done: () => {} };
  const folder = mkdtempSync(join(tmpdir(), "preview-"));
  // The condition is for "server-only" of Next.js, which otherwise refuses to load here.
  await Bun.$`bun --conditions=react-server ${seed} ${folder}`.cwd(root);
  return { url: `pglite:${folder}`, done: () => rmSync(folder, { recursive: true, force: true }) };
}
