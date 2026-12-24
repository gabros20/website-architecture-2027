import type { Kind } from "../features/artifacts/artifact.ts";

// The words of what the assistant makes: texts, tables, charts and pages.
export const artifacts = {
  title: "Artifacts",
  lead: "What the assistant has made for you. Ask for a letter, a table, a chart or a small web page, and it lands here with every earlier version.",
  none: "Nothing here yet. Ask for a chart in a conversation.",
  kinds: { text: "Text", table: "Table", chart: "Chart", page: "Page" } satisfies Record<Kind, string>,
  version: (n: number) => `version ${n}`,
  versions: "Version",
  newest: (n: number) => `${n} (newest)`,
  open: "Open",
  show: "Show here",
  hide: "Hide",
  loading: "Loading…",
  download: "Download",
  conversation: "To the conversation",
  back: "All artifacts",
  numbers: "The numbers",
  unknown: "unknown",
  alone:
    "This page runs in a closed frame. It can load nothing from the internet, and it has no way to your account or your other data.",
  delete: (title: string) => `Delete ${title}`,
  sure: "Delete it with all its versions?",
  yes: "Delete",
  no: "Keep it",
};
