import type { Db } from "../../server/db.server.ts";
import { lookBack } from "../chat/notes.server.ts";
import { tool, type Tool } from "../chat/tool.server.ts";
import { artifactTools } from "../artifacts/tools.server.ts";
import { connectedTools } from "../connections/tools.server.ts";
import { fileTools } from "../files/tools.server.ts";
import { memoryTools } from "../memory/tools.server.ts";
import { mailTools } from "../mail/tools.server.ts";
import { scheduleTools } from "../schedules/tools.server.ts";
import { skillTools } from "../skills/tools.server.ts";
import { teamTools } from "../team/tools.server.ts";
import { webTools } from "../web/tools.server.ts";

/** Everything the assistant can do for this person. A new tool goes into its feature, and here. */
export const toolsOf = async (db: Db, userId: string): Promise<Record<string, Tool>> => ({
  // Ours come last: a service can't take their place with a tool of the same name.
  ...(await connectedTools(db, userId)),
  ...artifactTools,
  ...fileTools,
  ...mailTools,
  ...memoryTools,
  ...scheduleTools,
  ...skillTools,
  ...teamTools,
  ...webTools,
  look_back: tool({ risk: "read", ...lookBack }),
});
