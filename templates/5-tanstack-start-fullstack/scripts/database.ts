import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** The database of `bun run preview`: empty and in memory. With files in tests/e2e/seeds/, a folder that they have
 * filled before the server opens it, for what no page can do. `done` takes the folder away again. */
export async function database(root: string) {
  if (!existsSync(join(root, "tests/e2e/seeds"))) return { url: "pglite:memory", done: () => {} };
  const folder = mkdtempSync(join(tmpdir(), "preview-"));
  // The condition is for "server-only" of Next.js, which otherwise refuses to load here.
  await Bun.$`bun --conditions=react-server scripts/fill.ts ${folder}`.cwd(root);
  return { url: `pglite:${folder}`, done: () => rmSync(folder, { recursive: true, force: true }) };
}
