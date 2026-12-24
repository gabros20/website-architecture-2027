import type { Db } from "../../server/db.server.ts";
import type { Tool } from "../chat/tool.server.ts";
import { fileTools } from "../files/tools.server.ts";
import { mailTools } from "../mail/tools.server.ts";
import { webTools } from "../web/tools.server.ts";

/** Everything the assistant can do for this person. A new tool goes into its feature, and here. */
export function toolsOf(_db: Db, _userId: string): Promise<Record<string, Tool>> {
  return Promise.resolve({ ...fileTools, ...mailTools, ...webTools });
}
