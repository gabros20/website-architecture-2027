import { z } from "../../lib/zod.ts";

/** What the assistant can make. `text` is Markdown, `page` is HTML, the other two are data that we draw ourselves. */
export type Kind = "text" | "table" | "chart" | "page";

const word = z.string().check(z.maxLength(200));

export const Table = z.object({
  columns: z.array(word).check(z.minLength(1), z.maxLength(20)),
  rows: z
    .array(z.array(z.union([z.string().check(z.maxLength(2000)), z.number(), z.null()])).check(z.maxLength(20)))
    .check(z.maxLength(500)),
});
export type Table = z.infer<typeof Table>;

export const Chart = z.object({
  /** Bars compare things. A line shows how something changes over time. */
  type: z.enum(["bar", "line"]),
  /** Stands behind every number: "%", " km". */
  unit: z.optional(z.string().check(z.maxLength(12))),
  labels: z.array(word).check(z.minLength(1), z.maxLength(200)),
  /** Six at most. Nobody can tell more colors apart. */
  series: z
    .array(z.object({ name: word, values: z.array(z.nullable(z.number())).check(z.maxLength(200)) }))
    .check(z.minLength(1), z.maxLength(6)),
});
export type Chart = z.infer<typeof Chart>;

/** A chart as a table, for people who want the numbers and for the download. */
export const tableOf = ({ labels, series }: Chart): Table => ({
  columns: ["", ...series.map((s) => s.name)],
  rows: labels.map((label, i) => [label, ...series.map((s) => s.values[i] ?? null)]),
});

/** One made thing, as a message of the conversation points to it. */
export interface Made {
  id: string;
  title: string;
  kind: Kind;
  version: number;
}

const Result = z.object({
  artifact: z.uuid(),
  title: z.string(),
  kind: z.enum(["text", "table", "chart", "page"]),
  version: z.int(),
});

/** What one of our tools made, from its result. */
export function madeIn(tool: string, ok: boolean, text: string): { made?: Made } {
  if (!ok || !/^(save|edit)_(text|table|chart|page)$/.test(tool)) return {};
  try {
    const { artifact: id, title, kind, version } = Result.parse(JSON.parse(text));
    return { made: { id, title, kind, version } };
  } catch {
    return {};
  }
}

/** A cell that begins like a formula would run in a spreadsheet. The sign in front makes it text. */
const cell = (value: string | number | null) => {
  if (typeof value === "number") return String(value);
  const text = /^[=+\-@\t\r]/.test(value ?? "") ? `'${value}` : (value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
export const csv = ({ columns, rows }: Table) => [columns, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
