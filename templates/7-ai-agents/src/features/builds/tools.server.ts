import { and, eq } from "drizzle-orm";
import { brand } from "../../lib/brand.ts";
import { z } from "../../lib/zod.ts";
import type { Db } from "../../server/db.server.ts";
import { hasGithub, openProject } from "../../server/github.server.ts";
import { models } from "../../server/models.server.ts";
import { Refused } from "../../server/outside.server.ts";
import { boxOf, hasSandbox } from "../../server/sandbox.server.ts";
import { callModel } from "../chat/call.server.ts";
import type { Model } from "../chat/model.ts";
import { lookBack } from "../chat/notes.server.ts";
import { readEntries } from "../chat/store.server.ts";
import { threads } from "../chat/tables.server.ts";
import { textOf } from "../chat/view.ts";
import { tool, type Asker, type Tool } from "../chat/tool.server.ts";
import { MINUTES, plain, runFor, tellOf, type Endings, type How } from "../sandbox/store.server.ts";
import { toolsFor } from "../sandbox/tools.server.ts";
import { costOf, mostOf, tokensIn } from "../usage/cost.ts";
import { limitsOf } from "../usage/limits.ts";
import { pay } from "../usage/pay.server.ts";
import { reviewInstructions, Wish } from "./build.ts";
import { limitOfBuild, listBuilds, listProjects, makeBuild, projectNamed, type Build } from "./store.server.ts";
import { builds, type Review } from "./tables.server.ts";
import { changesIn, diffIn, fill, flagsOf, isReady, sumOf } from "./work.server.ts";

/** So often a review sends the work back. After that a person gets it, with the remarks. */
const ROUNDS = 2;

const boxName = (id: string) => `build-${id}`;
const checkName = (id: string) => `check-${id}`;

/** What stays behind in the sandboxes when a build is deleted. */
export const removeBoxes = (id: string) =>
  Promise.all([boxName(id), checkName(id)].map((name) => boxOf(name).remove().catch(console.error)));

const readBuild = async (db: Db, id: string) => (await db.select().from(builds).where(eq(builds.id, id)))[0]!;

/** A check counts only for the changes it began with. */
export const checkEnding: Endings = {
  check: async (tx, { key }, look) => {
    const passed = look.code === 0;
    const [counts] = await tx
      .update(builds)
      .set({ checked: passed ? "green" : "red" })
      .where(eq(builds.checkedBy, key))
      .returning({ id: builds.id });
    return { passed: passed && !!counts, ...tellOf(look) };
  },
};
const endings: Endings = { ...plain, ...checkEnding };

export interface Doing extends How {
  github?: typeof openProject;
  reviewer?: (model: string) => Model;
}

/** Another model than the one that wrote it, when there is one. */
const otherThan = (id: string) => {
  const all = models();
  return all.find((model) => model.id !== id) ?? all[0]!;
};

/** The tools of the one who builds. Nothing in the sandbox can reach GitHub: we fetch the project for it, and we carry
 * out exactly the changes that were checked. */
export function builderTools(build: Build, doing: Doing = {}): Record<string, Tool> {
  const { boxes = boxOf, github = openProject, reviewer = otherThan } = doing;
  const { id, project } = build;

  /** GitHub's word that the person may write there counts for a while. A build can take longer than that. */
  function source() {
    if (project.until < new Date()) throw new Refused("The person has to sign in to GitHub again, under Builds.");
    return github(project);
  }
  /** Its files, from the commit it began with. */
  async function load(db: Db) {
    const remote = await source();
    const { base } = await readBuild(db, id);
    const from = base ?? (await remote.head());
    if (!base) await db.update(builds).set({ base: from }).where(eq(builds.id, id));
    return remote.files(from);
  }
  /** A new box with the project. */
  async function anew(db: Db, name: string, changes: Build["changes"]) {
    await boxes(name).remove();
    const box = boxes(name);
    await fill(box, await load(db), changes ?? []);
    return box;
  }
  let ready: Promise<string> | undefined;
  /** The box of this build. One that was cleared away in the meantime comes back with what was checked last. */
  const nameOf = ({ db }: Asker) =>
    (ready ??= (async () => {
      const name = boxName(id);
      if (!(await isReady(boxes(name)))) await anew(db, name, (await readBuild(db, id)).changes);
      return name;
    })().catch((error: unknown) => {
      ready = undefined;
      throw error;
    }));

  return {
    ...toolsFor(nameOf, doing),
    look_back: tool({ risk: "read", ...lookBack }),
    install_packages: tool({
      risk: "safe_write",
      repeatable: true,
      gives: ["strangers"],
      seconds: 120,
      about: "Gets the project ready with the command of the person, which may reach the package registries.",
      input: z.object({}),
      run: async (_, asker) => {
        if (!project.setup) throw new Refused("This project needs nothing to be installed");
        return runFor(asker, { box: await nameOf(asker), command: project.setup, open: true }, endings, doing);
      },
    }),
    check: tool({
      risk: "safe_write",
      repeatable: true,
      gives: ["strangers"],
      seconds: 120,
      about: `Checks your work: a fresh sandbox gets the project with your changes and runs \`${project.check}\` there. Files that .gitignore names don't come along. It may take ${MINUTES} minutes.`,
      input: z.object({}),
      run: async (_, asker) => {
        const { db, key } = asker;
        const before = async () => {
          const changes = await changesIn(boxes(await nameOf(asker)));
          if (!changes.length) throw new Refused("Nothing has changed yet");
          if (changes.some(({ path }) => /^\.github\/workflows\//i.test(path)))
            throw new Refused("Files in .github/workflows can't be changed from here. Leave them as they were.");
          const box = await anew(db, checkName(id), changes);
          // From the fresh sandbox: in the other one, git may tell what the one who builds wants it to.
          const diff = await diffIn(box);
          const found = { changes, diff, sum: sumOf(changes), flags: flagsOf(changes) };
          await db
            .update(builds)
            .set({ ...found, checked: "running", checkedBy: key })
            .where(eq(builds.id, id));
        };
        const command = [project.setup, project.check].filter(Boolean).join(" &&\n");
        return runFor(asker, { box: checkName(id), command, open: true, kind: "check", before }, endings, doing);
      },
    }),
    submit: tool({
      risk: "safe_write",
      repeatable: true,
      seconds: 240,
      about:
        "Hands in your work after its check has passed. Somebody reads it and either sends it back with remarks, or it goes to GitHub as a pull request. `title` says in one line what changes. `summary` says what you did and why, how you decided what was unclear, and what to look at, in the language of the project.",
      input: z.object({
        title: z.string().check(z.trim(), z.minLength(1), z.maxLength(100)),
        summary: z.string().check(z.trim(), z.minLength(1), z.maxLength(6_000)),
      }),
      run: async ({ title, summary }, asker) => {
        const { db } = asker;
        const now = await readBuild(db, id);
        if (now.checked !== "green") throw new Refused("Its check hasn't passed. Call check first.");
        if (sumOf(await changesIn(boxes(await nameOf(asker)))) !== now.sum)
          throw new Refused("Something has changed since the check. Call check again.");
        const same = and(eq(builds.id, id), eq(builds.sum, now.sum));
        const review = now.review?.sum === now.sum ? now.review : await read(asker, now, reviewer(now.model));
        await db.update(builds).set({ review }).where(same);
        if (!review.ok && now.rounds < ROUNDS) {
          await db
            .update(builds)
            .set({ rounds: now.rounds + 1 })
            .where(eq(builds.id, id));
          const next =
            "Mend what is right about this. What is wrong about it, answer in the summary. Then check and submit.";
          return { open: false, remarks: review.remarks, next };
        }
        const { url } = await (
          await source()
        ).open({
          branch: `assistant/${id}`,
          base: now.base!,
          changes: now.changes!,
          title: quiet(title.replace(/\s+/g, " ")),
          body: bodyOf(summary, review, now.flags, project.check),
        });
        await db.update(builds).set({ url, rounds: 0 }).where(eq(builds.id, id));
        return { open: true, url };
      },
    }),
  };
}

/** A name with @ would send a message to somebody. */
const quiet = (text: string) => text.replaceAll("@", "@\u200B");

const bodyOf = (summary: string, review: Review, flags: string[], check: string) =>
  [
    quiet(summary),
    !review.ok && `## What the review still says\n\n${quiet(review.remarks)}`,
    flags.length &&
      `## Look at these first\n\nThese files decide how the project is checked, and they changed:\n\n${flags.map((path) => `- \`${path.replaceAll("`", "'")}\``).join("\n")}`,
    `---\nBuilt by the assistant of ${brand}. This passed in a fresh sandbox: \`${check.replaceAll("`", "'")}\``,
  ]
    .filter(Boolean)
    .join("\n\n");

const Verdict = z.object({ ok: z.boolean(), remarks: z.string() });

/** Another model reads the change. It sees the task and the change, not how the work went or what its author says. */
async function read({ db, userId, threadId, signal, key }: Asker, build: typeof builds.$inferSelect, model: Model) {
  const room = (model.window - model.output) * 3 - 22_000;
  const diff = build.diff!.length > room ? `${build.diff!.slice(0, room)}\n[Cut here.]` : build.diff!;
  // The person may have written more to the one who builds.
  const later = (await readEntries(db, threadId)).flatMap(({ message }) =>
    message.role === "user" ? [textOf(message)] : [],
  );
  const content = `<task>\n${[build.task, ...later.slice(1)].join("\n\n").slice(0, 20_000)}\n</task>\n\n<change>\n${diff}\n</change>`;
  const size = tokensIn(reviewInstructions + content);
  const paid = await pay(
    db,
    userId,
    model.id,
    mostOf(size, model.output, model.price),
    async () => {
      const request = { instructions: reviewInstructions, messages: [{ role: "user" as const, content }] };
      const made = await callModel(model, `review-${build.id}`, request, { last: true, tell: () => {}, signal });
      if (!made.reached) throw made.error;
      const tokens = made.tokens ?? { fresh: size, cached: 0, written: 0, output: tokensIn(made.text) };
      const cost = made.cost ?? costOf(tokens, model.price);
      return { got: made.error ? "" : made.text, cost, tokens, reported: made.cost !== undefined };
    },
    { about: key.slice(0, key.indexOf(":")), limits: [...limitsOf(userId), limitOfBuild(build.id)] },
  );
  if (!paid.ok && paid.why === "limit") throw new Refused("The limit is reached, so nobody can read it now.");
  if (!paid.ok || !paid.got.trim()) throw new Refused("The one who reads it didn't answer. Submit it again.");
  const { ok, remarks } = verdictIn(paid.got);
  return { sum: build.sum!, ok, remarks: remarks.replaceAll("\0", "").slice(0, 6_000) };
}

/** What can't be read counts as a remark, never as a yes. */
export function verdictIn(text: string): z.infer<typeof Verdict> {
  try {
    const verdict = Verdict.safeParse(JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)));
    if (verdict.success) return verdict.data;
  } catch {}
  return { ok: false, remarks: text };
}

/** For the assistant. It can only propose: the person starts a build. */
export const buildTools = (): Record<string, Tool> =>
  hasSandbox() && hasGithub()
    ? {
        propose_build: tool({
          risk: "draft_only",
          repeatable: true,
          own: true,
          about:
            "Proposes to change the code of a project on GitHub. The person reads it and starts it. Then a developer works on it alone and opens a pull request, which the person merges. `project`: a name from see_builds. `task` says everything that developer needs: what should be different afterwards, why, and how one can tell that it works. They see nothing of this conversation.",
          input: z.extend(Wish, { project: z.string().check(z.maxLength(200)) }),
          run: async ({ project: name, title, task }, { db, userId, threadId, key: call }) => {
            const project = await projectNamed(db, userId, name);
            const [thread] = await db.select({ model: threads.model }).from(threads).where(eq(threads.id, threadId));
            await makeBuild(db, userId, project.id, { title, task, model: thread!.model, from: { threadId, call } });
            return "It is a proposal. The person finds it under Assistant, Builds, and starts it there. Nothing happens before.";
          },
        }),
        see_builds: tool({
          risk: "read",
          gives: ["private", "strangers"],
          own: true,
          about: "Shows the projects on GitHub that can be worked on, and how the latest builds stand.",
          input: z.object({}),
          run: async (_, { db, userId }) => ({
            projects: (await listProjects(db, userId)).filter((p) => p.open && p.check).map((p) => p.name),
            builds: (await listBuilds(db, userId))
              .slice(0, 10)
              .map(({ title, project, state, url, remarks }) => ({ title, project, state, url, remarks })),
          }),
        }),
      }
    : {};
