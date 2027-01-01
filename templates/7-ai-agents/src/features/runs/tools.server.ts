import type { Db } from "../../server/db.server.ts";
import { parts } from "../parts.ts";
import { lookBack } from "../chat/notes.server.ts";
import { tool, type Tool } from "../chat/tool.server.ts";
import { artifactTools } from "../artifacts/tools.server.ts";
import { buildTools, checkEnding } from "../builds/tools.server.ts";
import { connectedTools } from "../connections/tools.server.ts";
import { fileTools } from "../files/tools.server.ts";
import { memoryTools } from "../memory/tools.server.ts";
import { mailTools } from "../mail/tools.server.ts";
import { plain, type Endings } from "../sandbox/store.server.ts";
import { sandboxTools } from "../sandbox/tools.server.ts";
import { scheduleTools } from "../schedules/tools.server.ts";
import { skillTools } from "../skills/tools.server.ts";
import { teamTools } from "../team/tools.server.ts";
import { webTools } from "../web/tools.server.ts";

/** Everything the assistant can do for this person. A new tool goes into its feature, and here. `parts.ts` says what is on. */
export const toolsOf = async (db: Db, userId: string): Promise<Record<string, Tool>> => ({
  // Ours come last: a service can't take their place with a tool of the same name.
  ...(parts.connections && (await connectedTools(db, userId))),
  ...(parts.artifacts && artifactTools),
  ...buildTools(),
  ...fileTools,
  ...mailTools,
  ...(parts.memory && memoryTools),
  ...sandboxTools(),
  ...(parts.schedules && scheduleTools),
  ...(parts.skills && skillTools),
  ...(parts.team && teamTools),
  ...webTools,
  // What it finds was read in this conversation before, so that is known already.
  look_back: tool({ risk: "read", gives: [], ...lookBack }),
});

/** What becomes of a command in a sandbox when it is over, for every tool that starts one. */
export const endings: Endings = { ...plain, ...checkEnding };
