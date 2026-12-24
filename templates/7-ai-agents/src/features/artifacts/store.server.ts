import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { Refused } from "../../server/outside.server.ts";
import type { Kind, Made } from "./artifact.ts";
import { artifacts, artifactVersions } from "./tables.server.ts";

const mine = (userId: string, id: string) => and(eq(artifacts.userId, userId), eq(artifacts.id, id));

export const listArtifacts = (db: Db, userId: string) =>
  db
    .select({ id: artifacts.id, title: artifacts.title, kind: artifacts.kind, version: artifacts.version })
    .from(artifacts)
    .where(eq(artifacts.userId, userId))
    .orderBy(desc(artifacts.updatedAt), artifacts.id)
    .limit(500);

/** One version with its content, the newest unless you ask for another. */
export async function readArtifact(db: Db, userId: string, id: string, version?: number) {
  const [found] = await db
    .select({
      id: artifacts.id,
      kind: artifacts.kind,
      threadId: artifacts.threadId,
      newest: artifacts.version,
      version: artifactVersions.version,
      title: artifactVersions.title,
      content: artifactVersions.content,
    })
    .from(artifacts)
    .innerJoin(artifactVersions, eq(artifactVersions.artifactId, artifacts.id))
    .where(and(mine(userId, id), eq(artifactVersions.version, version ?? artifacts.version)));
  return found;
}

export const removeArtifact = (db: Db, userId: string, id: string) => db.delete(artifacts).where(mine(userId, id));

interface Work {
  userId: string;
  threadId: string;
  /** The same for the same call, so a second run after a crash changes nothing. */
  call: string;
  kind: Kind;
  title?: string | undefined;
  /** Another version of this one. */
  id?: string | undefined;
  /** The new content, or how it comes from the old one. */
  content: string | ((old: string) => string);
}

const GONE = "There is no such artifact. See list_artifacts.";

/** Saves a new artifact or a new version of one. */
export const save = (db: Db, { userId, threadId, call, kind, title, id, content }: Work): Promise<Made> =>
  db.transaction(async (tx) => {
    // Two runs of the same call wait for each other here.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${call}, 0))`);
    const [before] = await tx
      .select({
        id: artifacts.id,
        title: artifactVersions.title,
        kind: artifacts.kind,
        version: artifactVersions.version,
      })
      .from(artifactVersions)
      .innerJoin(artifacts, eq(artifacts.id, artifactVersions.artifactId))
      .where(and(eq(artifactVersions.call, call), eq(artifacts.userId, userId)));
    if (before) return before;

    if (id === undefined) {
      if (typeof content !== "string") throw new Refused(GONE);
      const name = title ?? "";
      const [made] = await tx.insert(artifacts).values({ userId, threadId, title: name, kind }).returning();
      await tx
        .insert(artifactVersions)
        .values({ artifactId: made!.id, version: 1, title: name, content: clean(content), call });
      return { id: made!.id, title: name, kind, version: 1 };
    }
    // Two changes at the same time: the second one works on what the first one saved.
    const [old] = await tx.select().from(artifacts).where(mine(userId, id)).for("update");
    if (!old) throw new Refused(GONE);
    if (old.kind !== kind)
      throw new Refused(`This artifact is a ${old.kind}. Use the tool for that, or save a new one.`);
    const newest = and(eq(artifactVersions.artifactId, id), eq(artifactVersions.version, old.version));
    const [last] = await tx.select().from(artifactVersions).where(newest);
    const next = {
      artifactId: id,
      version: old.version + 1,
      title: title ?? old.title,
      content: clean(typeof content === "string" ? content : content(last!.content)),
      call,
    };
    await tx.insert(artifactVersions).values(next);
    await tx.update(artifacts).set({ version: next.version, title: next.title }).where(mine(userId, id));
    return { id, title: next.title, kind, version: next.version };
  });

/** Postgres can't store this one sign. */
const clean = (text: string) => text.replaceAll("\0", "");
