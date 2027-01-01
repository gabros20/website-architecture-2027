/**
 * What the assistant can do next to answering, searching in files and the web, and writing mails. Set a part to false and
 * nobody sees it any more: its tools, what the model is told about it, its page and its clock are gone. Every tool less
 * makes each request a little cheaper, and a model with few tools picks the right one more often.
 *
 * What was saved stays in the database, so true brings it back. To be rid of a part for good, delete its folder too: the
 * types show every place that knew it. Code, a browser and builds are on when their settings in `.env.example` are there.
 */
export const parts = {
  /** Texts, tables, charts and small pages that somebody keeps. */
  artifacts: true,
  /** What it knows about a person from one conversation to the next. */
  memory: true,
  /** How somebody wants a kind of task done. */
  skills: true,
  /** Questions that ask themselves. */
  schedules: true,
  /** Helpers, and plans with several steps. */
  team: true,
  /** Services that speak MCP. */
  connections: true,
};

export type PartName = keyof typeof parts;

/** Which part a page belongs to. */
const pages: Record<string, PartName> = {
  artifacts: "artifacts",
  memory: "memory",
  skills: "skills",
  schedules: "schedules",
  plans: "team",
  team: "team",
  connections: "connections",
};

/** Whether there is such a page. The last part of its address decides, such as "memory" in /assistant/memory. */
export const isOn = (page: string) => !Object.hasOwn(pages, page) || parts[pages[page]!];
