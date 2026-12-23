// bun run preview: the built server with an empty database in memory. The browser tests run against it, and they create
// accounts and bookings, so a DATABASE_URL in your shell is ignored.
import { join } from "node:path";
import pkg from "../package.json" with { type: "json" };

const root = join(import.meta.dirname, "..");
const port = process.env.PORT ?? String(pkg.config.port);
const server = Bun.spawn([process.execPath, "--bun", "node_modules/next/dist/bin/next", "start", "--port", port], {
  cwd: root,
  stdio: ["ignore", "inherit", "inherit"],
  env: {
    ...process.env,
    NODE_ENV: "production",
    SITE_URL: process.env.SITE_URL ?? `http://localhost:${port}`,
    DATABASE_URL: "pglite:memory",
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? crypto.randomUUID() + crypto.randomUUID(),
  },
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => server.kill());
process.exit(await server.exited);
