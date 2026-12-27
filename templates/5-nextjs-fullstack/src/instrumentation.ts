import type { Instrumentation } from "next";

/** Next.js calls this when the server starts. One without its settings stops here and says which are missing, instead
 * of answering every visitor with an error. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { env } = await import("./server/env.server.ts");
  try {
    env();
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
}

/** Next.js writes the error itself. This adds where it happened, without the query: links from mails have secrets there. */
export const onRequestError: Instrumentation.onRequestError = (error, { method, path }, { routeType }) => {
  const { digest = "no digest" } = error as { digest?: string };
  console.error(`${method} ${path.split("?")[0]} failed (${routeType}, ${digest})`);
};
