// bun run preview: the built server with an empty database in memory. The browser tests run against it, and they create
// accounts and bookings, so a DATABASE_URL in your shell is ignored.
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const { config } = (await Bun.file(join(root, "package.json")).json()) as { config: { port: number } };
const port = process.env.PORT ?? String(config.port);
const server = Bun.spawn(["node", ".next/standalone/server.js"], {
  cwd: root,
  stdio: ["ignore", "inherit", "inherit"],
  env: {
    ...process.env,
    NODE_ENV: "production",
    PORT: port,
    HOSTNAME: "localhost",
    SITE_URL: `http://localhost:${port}`,
    DATABASE_URL: "pglite:memory",
    BETTER_AUTH_SECRET: crypto.randomUUID() + crypto.randomUUID(),
  },
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => server.kill());
process.exit(await server.exited);
