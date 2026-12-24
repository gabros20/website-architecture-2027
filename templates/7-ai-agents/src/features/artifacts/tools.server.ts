import { z } from "../../lib/zod.ts";
import { Refused } from "../../server/outside.server.ts";
import { tool, type Asker, type Tool } from "../chat/tool.server.ts";
import { Chart, Table, type Kind } from "./artifact.ts";
import { listArtifacts, readArtifact, save } from "./store.server.ts";

const title = z.string().check(z.minLength(1), z.maxLength(120));
const artifact = z.optional(z.uuid());
const long = z.string().check(z.minLength(1), z.maxLength(200_000));
/** How much of one a result shows. The rest is one more call away. */
const ROOM = 16_000;

const make = async (
  kind: Kind,
  { db, userId, threadId, key }: Asker,
  work: { title?: string; id?: string | undefined; content: string | ((old: string) => string) },
) => {
  const { id, ...made } = await save(db, { userId, threadId, call: key, kind, ...work });
  return { artifact: id, ...made };
};

const edits = z
  .array(z.object({ old: z.string().check(z.minLength(1)), new: z.string() }))
  .check(z.minLength(1), z.maxLength(50));

/** Replaces words that stand there exactly once, so nothing changes that nobody meant. */
const edited = (list: z.infer<typeof edits>) => (text: string) =>
  list.reduce((now, { old, new: next }) => {
    const [head, ...rest] = now.split(old);
    if (rest.length !== 1)
      throw new Refused(`${rest.length ? "Stands there more than once" : "Not found"}: ${old.slice(0, 200)}`);
    return head! + next + rest[0]!;
  }, text);

/** It can be undone, since every version stays, and a second run after a crash finds the first one. */
const saves = { risk: "safe_write", repeatable: true } as const;
/** A page runs in a frame that opens no address. But a browser can't close every way out: a call over WebRTC still leaves
 * (measured in Chrome 159). So a page counts as something that is sent. */
const page = { ...saves, sends: true } as const;
const AGAIN = "With `artifact` it becomes the next version of that one.";
const EDIT = "Replaces parts of it. Each `old` has to stand there exactly once.";

export const artifactTools: Record<string, Tool> = {
  save_text: tool({
    ...saves,
    about: `Saves a text that the person will keep or go on working with, in Markdown. ${AGAIN}`,
    input: z.object({ title, text: long, artifact }),
    run: (input, asker) => make("text", asker, { title: input.title, id: input.artifact, content: input.text }),
  }),
  save_table: tool({
    ...saves,
    about: `Saves a table. Numbers go in as numbers. ${AGAIN}`,
    input: z.object({ title, ...Table.shape, artifact }),
    run: ({ title: name, artifact: id, ...table }, asker) => {
      if (table.rows.some((row) => row.length !== table.columns.length))
        throw new Refused("Every row needs one value for each column. Use null for an empty one.");
      return make("table", asker, { title: name, id, content: JSON.stringify(table) });
    },
  }),
  save_chart: tool({
    ...saves,
    about: `Draws a chart: "bar" compares things, "line" shows a change over time. Each series has one value for each label, null where none is known. All series share one unit. ${AGAIN}`,
    input: z.object({ title, ...Chart.shape, artifact }),
    run: ({ title: name, artifact: id, ...chart }, asker) => {
      if (chart.series.some((s) => s.values.length !== chart.labels.length))
        throw new Refused("Every series needs one value for each label. Use null for an unknown one.");
      return make("chart", asker, { title: name, id, content: JSON.stringify(chart) });
    },
  }),
  save_page: tool({
    ...page,
    about: `Saves a small web page or tool as one HTML file, with its styles and scripts inside. It runs without network, storage or links, so it can load nothing. ${AGAIN}`,
    input: z.object({ title, html: long, artifact }),
    run: (input, asker) => make("page", asker, { title: input.title, id: input.artifact, content: input.html }),
  }),
  edit_text: tool({
    ...saves,
    about: `Changes a saved text. ${EDIT}`,
    input: z.object({ artifact: z.uuid(), edits }),
    run: (input, asker) => make("text", asker, { id: input.artifact, content: edited(input.edits) }),
  }),
  edit_page: tool({
    ...page,
    about: `Changes a saved page. ${EDIT}`,
    input: z.object({ artifact: z.uuid(), edits }),
    run: (input, asker) => make("page", asker, { id: input.artifact, content: edited(input.edits) }),
  }),
  list_artifacts: tool({
    risk: "read",
    gives: ["private", "strangers"],
    about: "Lists the texts, tables, charts and pages that were saved for the person, the latest first.",
    input: z.object({}),
    run: async (_, { db, userId }) =>
      (await listArtifacts(db, userId)).slice(0, 100).map(({ id, ...rest }) => ({ artifact: id, ...rest })),
  }),
  // It may hold what another conversation read in files and on web pages.
  read_artifact: tool({
    risk: "read",
    gives: ["private", "strangers"],
    about: "Reads a saved artifact, from the letter `from` on. Gives the place where to read on as `next`.",
    input: z.object({ artifact: z.uuid(), version: z.optional(z.int()), from: z.optional(z.int().check(z.gte(0))) }),
    run: async ({ artifact: id, version, from = 0 }, { db, userId }) => {
      const found = await readArtifact(db, userId, id, version);
      if (!found) return "There is no such artifact. See list_artifacts.";
      const { title: name, kind, content } = found;
      const next = from + ROOM < content.length ? from + ROOM : undefined;
      return { title: name, kind, version: found.version, content: content.slice(from, from + ROOM), next };
    },
  }),
};
