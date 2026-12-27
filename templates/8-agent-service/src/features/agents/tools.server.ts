import type { Tool } from "../chat/tool.server.ts";
import { computerTools } from "../computer/computer.server.ts";
import { boxName, toolsFor } from "../sandbox/tools.server.ts";
import { searchTool } from "../web/search.server.ts";
import { siteTool } from "../web/site.server.ts";
import { webTools } from "../web/tools.server.ts";

/** Tools that every agent may name in its agent.md. One that only a single agent needs goes into its own folder. */
export const common: Record<string, Tool> = {
  ...webTools,
  search_web: searchTool,
  read_site: siteTool,
  // Each task has a sandbox of its own. Without a place for them, these say so.
  ...toolsFor(({ threadId }) => Promise.resolve(boxName(threadId))),
  ...computerTools(),
};
