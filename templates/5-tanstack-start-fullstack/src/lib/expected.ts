import type { Problem } from "../words/index.ts";

/** A problem the visitor can do something about. It carries a code, and the page says it in its own language. */
export class Expected extends Error {
  constructor(readonly code: Problem) {
    super(code);
  }
}

/** What may leave the server: redirects and Expected problems as they are, the code "internal" for everything else. */
export const forVisitors = (error: unknown) =>
  !(error instanceof Error) || error instanceof Expected ? error : new Error("internal");
