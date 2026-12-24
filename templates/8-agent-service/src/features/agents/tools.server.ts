import type { Tool } from "../chat/tool.server.ts";
import { webTools } from "../web/tools.server.ts";

/** Tools that every agent can have. It gets the ones that its agent.md names. A tool for one agent goes into its own
 * folder: agents/<name>/tools/<tool>.ts. */
export const common: Record<string, Tool> = { ...webTools };
