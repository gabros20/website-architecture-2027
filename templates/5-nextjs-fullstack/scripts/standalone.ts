// The last step of bun run build. Next.js leaves the browser files out of .next/standalone, because a CDN could serve
// them. Here the server does it, so they are copied in and that one folder is the whole app. Vercel packs it by itself.
import { cp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const app = join(root, ".next/standalone");
if (existsSync(app)) {
  await cp(join(root, "public"), join(app, "public"), { recursive: true });
  await cp(join(root, ".next/static"), join(app, ".next/static"), { recursive: true });
  // bun run preview makes its tables in memory from these. A real database gets them from bun run db:migrate.
  await cp(join(root, "drizzle"), join(app, "drizzle"), { recursive: true });
  // The build also copies the settings of this computer. The server gets its own when it starts.
  for (const file of new Bun.Glob(".env*").scanSync({ cwd: app, dot: true })) await rm(join(app, file));
}
