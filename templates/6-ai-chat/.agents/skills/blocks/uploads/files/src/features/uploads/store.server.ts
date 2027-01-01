import { and, desc, eq, inArray, lte, ne, sql, sum } from "drizzle-orm";
import { Expected } from "../../lib/expected.ts";
import type { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { Upload } from "./input.ts";
import { copy, downloadAddress, erase, type FileStore, lookAt, UPLOAD_SECONDS, uploadAddress } from "./sign.server.ts";
import { uploads } from "./tables.server.ts";

// Files with an owner. `owner` is a name like in the other blocks: `user:${user.id}`, or `team:${team}` after you have
// asked whether this person is in that team.

/** How much one owner may have in the store, in bytes. */
export const MOST = 1_000_000_000;

function fileStore(): FileStore {
  const { FILES_ADDRESS: address, FILES_REGION: region, FILES_KEY_ID: id, FILES_KEY: key } = env();
  if (!address || !id || !key) throw new Error("Missing settings: FILES_ADDRESS, FILES_KEY_ID, FILES_KEY");
  return { address, region: region ?? "auto", accessKeyId: id, secretAccessKey: key };
}

const its = (owner: string, id: string) => and(eq(uploads.id, id), eq(uploads.owner, owner));
/** So long the address of the upload can be used, and a slow one may need longer to arrive. */
const OPEN = sql`2 * ${UPLOAD_SECONDS} * interval '1 second'`;

/** Before the browser sends it. Then send the file to `url`, and call `confirm` with the id. */
export async function begin(db: Db, owner: string, file: z.infer<typeof Upload>) {
  const { name, type, size } = Upload.parse(file);
  const store = fileStore();
  const id = await db.transaction(async (tx) => {
    // One after the other for each owner, or ten at once all find the last free place.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`uploads:${owner}`}, 0))`);
    const [now] = await tx
      .select({ size: sum(uploads.size).mapWith(Number) })
      .from(uploads)
      .where(eq(uploads.owner, owner));
    if ((now?.size ?? 0) + size > MOST) throw new Expected("uploadsFull");
    const [made] = await tx.insert(uploads).values({ owner, name, type, size }).returning({ id: uploads.id });
    return made!.id;
  });
  return { id, url: await uploadAddress(store, `new/${id}`, { type, size }) };
}

/** Whether the file has arrived and is what was announced. From then on nobody can change it: it gets another name, and
 * the address of the upload doesn't open that one. */
export async function confirm(db: Db, owner: string, id: string) {
  const store = fileStore();
  return db.transaction(async (tx) => {
    // One after the other for each file, also while the store is asked. Or a slow second one copies what was sent after
    // the first had confirmed.
    const [row] = await tx
      .select()
      .from(uploads)
      .where(and(its(owner, id), ne(uploads.state, "gone")))
      .for("update");
    if (!row) return false;
    if (row.state === "kept") return true;
    const found = await lookAt(store, `new/${id}`);
    if (!found || found.size !== row.size || found.type !== row.type) return false;
    if (!(await copy(store, `new/${id}`, `kept/${id}`, found.mark))) return false;
    await tx
      .update(uploads)
      .set({ state: "kept", due: sql`greatest(now(), ${uploads.createdAt} + ${OPEN})` })
      .where(eq(uploads.id, id));
    return true;
  });
}

const theirs = (owner: string) => and(eq(uploads.owner, owner), eq(uploads.state, "kept"));

export const uploadsOf = (db: Db, owner: string) =>
  db
    .select({
      id: uploads.id,
      name: uploads.name,
      type: uploads.type,
      size: uploads.size,
      createdAt: uploads.createdAt,
    })
    .from(uploads)
    .where(theirs(owner))
    .orderBy(desc(uploads.createdAt), desc(uploads.id));

/** For one minute, and for everybody who has it. Null when it isn't theirs. */
export async function addressOf(db: Db, owner: string, id: string) {
  const [row] = await db
    .select({ name: uploads.name })
    .from(uploads)
    .where(and(eq(uploads.id, id), theirs(owner)));
  return row ? downloadAddress(fileStore(), `kept/${id}`, row.name) : null;
}

/** Not at once: the address of the upload may still work, and somebody may be confirming it at this moment. */
const gone = {
  state: "gone" as const,
  due: sql`greatest(now() + interval '2 minutes', ${uploads.createdAt} + ${OPEN})`,
};

/** Nobody gets it any more from here on. The clock deletes it in the store. */
export async function remove(db: Db, owner: string, id: string) {
  const done = await db
    .update(uploads)
    .set(gone)
    .where(and(its(owner, id), ne(uploads.state, "gone")))
    .returning({ id: uploads.id });
  return done.length === 1;
}

/** When a person or a team goes. Call it in the same transaction. */
export async function removeAllOf(db: Db, owner: string) {
  await db
    .update(uploads)
    .set(gone)
    .where(and(eq(uploads.owner, owner), ne(uploads.state, "gone")));
}

/** Deletes in the store what is due: uploads that nobody finished, what came after the confirming, and what was removed.
 * First the file and then its row, so a store that is away makes it late and never forgotten. */
export async function clearUploads(db: Db) {
  const isDue = lte(uploads.due, sql`now()`);
  await db
    .update(uploads)
    .set(gone)
    .where(and(eq(uploads.state, "new"), isDue));
  const next = db.select({ id: uploads.id }).from(uploads).where(isDue).orderBy(uploads.due).limit(20);
  const due = await db
    .update(uploads)
    // They are ours for ten minutes. What fails is due again after that.
    .set({ due: sql`now() + interval '10 minutes'` })
    .where(inArray(uploads.id, next.for("update", { skipLocked: true })))
    .returning({ id: uploads.id, state: uploads.state });
  if (!due.length) return;
  const store = fileStore();
  const said = await Promise.allSettled(
    due.map(async ({ id, state }) => {
      await erase(store, `new/${id}`);
      if (state === "gone") {
        await erase(store, `kept/${id}`);
        await db.delete(uploads).where(eq(uploads.id, id));
      } else
        await db
          .update(uploads)
          .set({ due: null })
          .where(and(eq(uploads.id, id), eq(uploads.state, "kept")));
    }),
  );
  for (const one of said) if (one.status === "rejected") throw one.reason;
}
