import type { Instrumentation } from "next";
import { requestForLog } from "./lib/log.server.ts";

/** Next.js calls this when the server starts. One without its settings stops here and says which are missing, instead
 * of answering every visitor with an error. */
export async function register() {
  // Around everything and not as an early return: only so the build leaves it out for the other runtime.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { env } = await import("./server/env.server.ts");
    try {
      // Next.js writes localhost for it, takes its own pages for those of another server, and calls itself without end.
      if (/^(127\.|::1$)/.test(process.env.HOSTNAME ?? "")) throw new Error("Set HOSTNAME to localhost or 0.0.0.0");
      env();
    } catch (error) {
      console.error(error);
      process.exit(1);
    }
  }
}

/** Next.js writes the error itself. This adds which request it was. */
export const onRequestError: Instrumentation.onRequestError = (error, { method, path, headers }, { routeType }) => {
  const { digest = "no digest" } = error as { digest?: string };
  console.error(`${requestForLog(method, path, (name) => headers[name])} failed (${routeType}, ${digest})`);
};
