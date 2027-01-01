import { eq } from "drizzle-orm";
import type { Tx } from "../../server/db.server.ts";
import { readEntries } from "../chat/store.server.ts";
import { threads } from "../chat/tables.server.ts";
import { remind } from "../memory/store.server.ts";
import { parts } from "../parts.ts";
import type { Given } from "./store.server.ts";
import { introduce } from "../team/store.server.ts";
import { offer } from "../skills/store.server.ts";

/**
 * What the model should know before it answers, as if it had called these tools. Each one gets what this conversation
 * holds and gives only what is not in there yet. When notes took the place of its beginning, everything comes again.
 */
export async function begin(tx: Tx, { userId, threadId }: { userId: string; threadId: string }): Promise<Given[]> {
  const [thread] = await tx.select({ notes: threads.notes }).from(threads).where(eq(threads.id, threadId));
  const heard = JSON.stringify(await readEntries(tx, threadId, thread!.notes ?? 0));
  const given = [
    parts.team ? await introduce(tx, userId, heard) : undefined,
    parts.skills ? await offer(tx, userId, heard) : undefined,
    parts.memory ? await remind(tx, userId, heard) : undefined,
  ];
  return given.filter((g) => g !== undefined);
}
