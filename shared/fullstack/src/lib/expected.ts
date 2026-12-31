import type { Problem } from "../words/index.ts";

/** A problem the visitor can do something about. It carries a code, and the page says it in its own language. */
export class Expected extends Error {
  constructor(readonly code: Problem) {
    super(code);
  }
}

/** A redirect, or "there is no such page". The framework throws them and waits for them. */
const isWay = (error: unknown) =>
  error instanceof Response || (error as { isNotFound?: unknown } | null | undefined)?.isNotFound === true;

/** What may leave the server: those and Expected problems as they are, the code "internal" for everything else. Some
 * packages throw a plain object, with a whole query in it. */
export const forVisitors = (error: unknown) =>
  error instanceof Expected || isWay(error) ? error : new Error("internal");
