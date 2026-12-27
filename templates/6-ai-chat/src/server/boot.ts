import { env } from "./env.server.ts";

interface Nitro {
  hooks: {
    hook(name: "close", run: () => void): unknown;
    hook(name: "request", run: (event: { req: Request }) => void): unknown;
  };
}
/** Only there when the server runs on Bun. */
type OnBun = Request & { runtime?: { bun?: { server?: { timeout: (request: Request, seconds: number) => void } } } };

/** Nitro calls this when the server starts. */
export default function boot({ hooks }: Nitro) {
  // A server without its settings stops here and says which are missing, instead of answering everybody with an error.
  env();

  // Bun hangs up on a request that has been quiet for ten seconds, also while we still work on its answer. The visitor
  // gets nothing and the log says nothing. A proxy in front has its own limit for connections that really are dead.
  hooks.hook("request", ({ req }) => (req as OnBun).runtime?.bun?.server?.timeout(req, 120));

  // A host that stops a server waits about ten seconds and then kills it. After the last request open connections, such
  // as those to the database, would keep the server alive for longer than that. So whatever still works gets three more
  // seconds, and then it ends.
  hooks.hook("close", () => void setTimeout(() => process.exit(0), 3_000).unref());
}
