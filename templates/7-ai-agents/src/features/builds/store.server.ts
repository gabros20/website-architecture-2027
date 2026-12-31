import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { brand } from "../../lib/brand.ts";
import { Expected } from "../../lib/expected.ts";
import type { Db, Tx } from "../../server/db.server.ts";
import { installUrl, projectsOf, signInUrl, type Found } from "../../server/github.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { seal, unseal } from "../../server/seal.server.ts";
import { ask } from "../chat/store.server.ts";
import { runs, threads } from "../chat/tables.server.ts";
import { stop } from "../runs/store.server.ts";
import { DOLLAR } from "../usage/cost.ts";
import type { Limit } from "../usage/store.server.ts";
import { usage } from "../usage/tables.server.ts";
import { builderInstructions, type Commands, type Wish } from "./build.ts";
import { builds, projects } from "./tables.server.ts";

export type Project = typeof projects.$inferSelect;
export type Build = typeof builds.$inferSelect & { project: Project };

const DAY = 24 * 60 * 60_000;

/** What one build may cost, besides the limits of its person. */
export const limitOfBuild = (id: string): Limit => ({ key: `build:${id}`, most: 5 * DOLLAR });

/** The way to GitHub: to sign in, or to choose what the app may touch. `state` comes back with the person, and only
 * theirs opens here. */
export function toGithub(userId: string, where: "signIn" | "choose") {
  const verifier = randomBytes(32).toString("base64url");
  const until = Date.now() + 10 * 60_000;
  if (where === "choose") return installUrl(seal({ until }, `github ${userId}`));
  return signInUrl(seal({ until, verifier }, `github ${userId}`), verifier);
}

/** GitHub sends the person back with a code. */
export async function backFromGithub(db: Db, userId: string, answer: URLSearchParams, now = Date.now()) {
  const state = unseal(answer.get("state") ?? "", `github ${userId}`) as
    { until: number; verifier?: string } | undefined;
  const code = answer.get("code");
  if (!state || state.until < now || !code) return false;
  try {
    await saveProjects(db, userId, await projectsOf(code, state.verifier));
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
}

/** The projects GitHub named just now are open for 30 days. All others are closed, until it names them again. */
export const saveProjects = (db: Db, userId: string, found: Found[], now = new Date()) =>
  db.transaction(async (tx) => {
    await tx.update(projects).set({ until: now }).where(eq(projects.userId, userId));
    const until = new Date(now.getTime() + 30 * DAY);
    for (const one of found)
      await tx
        .insert(projects)
        .values({ userId, ...one, until })
        .onConflictDoUpdate({
          target: [projects.userId, projects.githubId],
          set: { installation: one.installation, name: one.name, until },
        });
  });

export async function setCommands(db: Db, userId: string, id: string, commands: Commands) {
  const mine = and(eq(projects.userId, userId), eq(projects.id, id));
  const done = await db.update(projects).set(commands).where(mine).returning({ id: projects.id });
  if (!done.length) throw new Expected("noProject");
}

export const listProjects = async (db: Db, userId: string, now = new Date()) =>
  (await db.select().from(projects).where(eq(projects.userId, userId)).orderBy(asc(projects.name))).map(
    ({ id, name, setup, check, until }) => ({ id, name, setup, check, open: until > now }),
  );

interface New extends Wish {
  model: string;
  /** From a conversation: which one, and the call that wants it. */
  from?: { threadId: string; call: string };
}

/** Writes down what to build, once for each call. Nothing happens before `startBuild`. */
export async function makeBuild(db: Db, userId: string, projectId: string, { from, ...wish }: New) {
  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.userId, userId), eq(projects.id, projectId)));
  if (!project) throw new Expected("noProject");
  const [made] = await db
    .insert(builds)
    .values({ ...wish, userId, projectId, from: from?.threadId, call: from?.call })
    .onConflictDoNothing()
    .returning({ id: builds.id });
  return made?.id;
}

/** For a model, which knows names. Only a project whose check the person wrote down can be built in. */
export async function projectNamed(db: Db, userId: string, name: string) {
  const ready = (await listProjects(db, userId)).filter((project) => project.open && project.check);
  const found = ready.find((project) => project.name.toLowerCase() === name.toLowerCase());
  if (found) return found;
  const names = ready.map((project) => project.name).join(", ");
  throw new Refused(names ? `There is no ${name} here. There are: ${names}.` : "No project is connected yet");
}

const one = (db: Db, where: ReturnType<typeof and>) =>
  db.select().from(builds).innerJoin(projects, eq(projects.id, builds.projectId)).where(where);

/** The build that this conversation works on. */
export async function buildIn(db: Db, threadId: string): Promise<Build | undefined> {
  const [row] = await one(db, eq(builds.threadId, threadId));
  return row && { ...row.builds, project: row.projects };
}

const ACTIVE = ["working", "waiting", "away"] as const;
const isActive = (status: string | null | undefined) => (ACTIVE as readonly string[]).includes(status ?? "");

async function lastRunIn(db: Db, threadId: string) {
  const [run] = await db.select().from(runs).where(eq(runs.threadId, threadId)).orderBy(desc(runs.seq)).limit(1);
  return run;
}

/** Locks a build of this person, so two clicks at once start one. */
const change = <T>(db: Db, userId: string, id: string, work: (tx: Tx, build: Build) => Promise<T>) =>
  db.transaction(async (tx) => {
    const [row] = await one(tx, and(eq(builds.userId, userId), eq(builds.id, id))).for("update", { of: builds });
    if (!row) throw new Expected("noBuild");
    return work(tx, { ...row.builds, project: row.projects });
  });

/** Begins with a proposal, or goes on with a build that ended without a pull request. */
export const startBuild = (db: Db, userId: string, id: string, now = new Date()) =>
  change(db, userId, id, async (tx, build) => {
    if (build.project.until <= now) throw new Expected("projectSignIn");
    if (!build.project.check) throw new Expected("projectCheck");
    const before = build.threadId ? await lastRunIn(tx, build.threadId) : undefined;
    if (isActive(before?.status)) return;
    const threadId = build.threadId ?? crypto.randomUUID();
    await ask(tx, userId, {
      id: crypto.randomUUID(),
      threadId,
      text: before ? "Go on where you stopped, until the pull request is open." : build.task,
      model: build.model,
      instructions: builderInstructions(brand),
    });
    if (build.threadId) return;
    // Strangers may have written in the project, and it can be private. So a command with the network asks the person.
    const seen = { strangers: true, private: true };
    await tx
      .update(threads)
      .set({ title: build.title, helper: "", from: build.from, ...seen })
      .where(eq(threads.id, threadId));
    await tx.update(builds).set({ threadId }).where(eq(builds.id, id));
  });

export const stopBuild = (db: Db, userId: string, id: string) =>
  change(db, userId, id, async (tx, { threadId }) => {
    const run = threadId ? await lastRunIn(tx, threadId) : undefined;
    if (run) await stop(tx, userId, run.id);
  });

/** Forgets a build and its conversation. What is on GitHub stays there. */
export const deleteBuild = (db: Db, userId: string, id: string) =>
  change(db, userId, id, async (tx, { threadId }) => {
    await tx.delete(builds).where(eq(builds.id, id));
    if (threadId) await tx.delete(threads).where(eq(threads.id, threadId));
  });

/** For the page and for the assistant: how each build stands and what it cost. */
export async function listBuilds(db: Db, userId: string) {
  const rows = await db
    .select({ build: builds, project: projects.name })
    .from(builds)
    .innerJoin(projects, eq(projects.id, builds.projectId))
    .where(eq(builds.userId, userId))
    .orderBy(desc(builds.createdAt), builds.id)
    .limit(30);
  const ids = rows.flatMap(({ build }) => build.threadId ?? []);
  const last = ids.length
    ? await db
        .selectDistinctOn([runs.threadId], { threadId: runs.threadId, status: runs.status })
        .from(runs)
        .where(inArray(runs.threadId, ids))
        .orderBy(runs.threadId, desc(runs.seq))
    : [];
  const costs = ids.length
    ? await db
        .select({ threadId: runs.threadId, cost: sql<number>`sum(${usage.cost})`.mapWith(Number) })
        .from(usage)
        .innerJoin(runs, eq(runs.id, usage.about))
        .where(inArray(runs.threadId, ids))
        .groupBy(runs.threadId)
    : [];
  return rows.map(({ build, project }) => {
    const status = last.find((run) => run.threadId === build.threadId)?.status;
    const state = !build.threadId
      ? ("draft" as const)
      : status === "waiting"
        ? ("waiting" as const)
        : isActive(status)
          ? ("working" as const)
          : build.url
            ? ("open" as const)
            : ("stuck" as const);
    const { id, title, task, from, threadId, url, checked, review, flags } = build;
    const remarks = review?.ok === false ? review.remarks : "";
    const cost = costs.find((c) => c.threadId === threadId)?.cost ?? 0;
    return { id, title, task, project, from, threadId, url, checked, remarks, flags, state, cost };
  });
}
export type ShownBuild = Awaited<ReturnType<typeof listBuilds>>[number];
