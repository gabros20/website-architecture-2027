import type { Words } from "../../words/index.ts";

/** A sample machine in the page's language. A machine of your own shows what the database says. */
export const machine = <T extends { id: string; name: string; note: string }>(words: Words, tool: T): T => ({
  ...tool,
  ...words.machines[tool.id],
});
