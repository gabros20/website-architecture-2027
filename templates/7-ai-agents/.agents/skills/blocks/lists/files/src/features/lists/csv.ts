type Cell = string | number | Date;

/** Spreadsheets run a text that starts like a formula. A quote in front keeps it a text. */
const cell = (value: Cell) => {
  const text = value instanceof Date ? value.toISOString() : String(value);
  return `"${(typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
};
export const csvLine = (values: Cell[]) => `${values.map(cell).join(",")}\r\n`;

/** A whole list as a file, read page by page: csvOf(["Name"], (after) => projectsOf(…, { after }, 500), (row) => [row.name]) */
export async function* csvOf<Row>(
  head: string[],
  read: (after?: string) => Promise<{ rows: Row[]; next: string | null }>,
  line: (row: Row) => Cell[],
) {
  // Excel reads UTF-8 only with this sign in front.
  yield `\uFEFF${csvLine(head)}`;
  let after: string | undefined;
  do {
    const page = await read(after);
    yield page.rows.map((row) => csvLine(line(row))).join("");
    after = page.next ?? undefined;
  } while (after);
}

/** The answer with that file. It is made only as fast as the visitor takes it, and stops when they leave. */
export function csvAnswer(name: string, parts: AsyncGenerator<string>) {
  const bytes = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const part = await parts.next();
      if (part.done) controller.close();
      else controller.enqueue(bytes.encode(part.value));
    },
    async cancel() {
      await parts.return(undefined);
    },
  });
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
