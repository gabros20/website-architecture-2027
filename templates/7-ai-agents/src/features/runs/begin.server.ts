import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { readEntries } from "../chat/store.server.ts";
import { threads } from "../chat/tables.server.ts";
import { remind } from "../memory/store.server.ts";
import { introduce } from "../team/store.server.ts";
import { offer } from "../skills/store.server.ts";

export interface Given {
  tool: string;
  result: string;
}

/**
 * What the model should know before it answers, as if it had called these tools. Each one gets what this conversation
 * holds and gives only what is not in there yet. When notes took the place of its beginning, everything comes again.
 */
export async function begin(tx: Db, { userId, threadId }: { userId: string; threadId: string }): Promise<Given[]> {
  const [thread] = await tx.select({ notes: threads.notes }).from(threads).where(eq(threads.id, threadId));
  const heard = JSON.stringify(await readEntries(tx, threadId, thread!.notes ?? 0));
  const given = [await introduce(tx, userId, heard), await offer(tx, userId, heard), await remind(tx, userId, heard)];
  return given.filter((g) => g !== undefined);
}
