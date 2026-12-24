interface Item {
  str: string;
  y: number;
  fontSize: number;
  hasEOL: boolean;
}

/** The size most of the text has, so larger lines can be told apart. */
export function usualSize(items: Item[]) {
  const letters = new Map<number, number>();
  for (const { str, fontSize } of items) {
    const size = Math.round(fontSize * 2) / 2;
    letters.set(size, (letters.get(size) ?? 0) + str.length);
  }
  return [...letters].toSorted((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

/** A PDF only knows letters at places. This puts lines together again, with paragraphs and headings. */
export function linesOf(items: Item[], usual: number) {
  const lines: { text: string; y: number; size: number }[] = [];
  let open: (typeof lines)[number] | undefined;
  for (const { str, y, fontSize, hasEOL } of items) {
    if (!open) lines.push((open = { text: "", y, size: fontSize }));
    open.text += str;
    open.size = Math.max(open.size, str.trim() ? fontSize : 0);
    if (hasEOL) open = undefined;
  }
  let text = "";
  let last: (typeof lines)[number] | undefined;
  for (const line of lines.filter((l) => l.text.trim())) {
    const title = line.size > usual * 1.15 && line.text.trim().length < 150;
    const wasTitle = !!last && last.size > usual * 1.15;
    const gap = last ? Math.abs(last.y - line.y) > line.size * 1.7 : true;
    if (title) text += `${text && "\n\n"}${line.size > usual * 1.5 ? "#" : "##"} ${line.text.trim()}`;
    else if (!text || gap || wasTitle) text += `${text && "\n\n"}${line.text.trim()}`;
    // A word that was cut at the end of the line.
    else if (/\p{Ll}-$/u.test(text) && /^\p{Ll}/u.test(line.text.trim())) text = text.slice(0, -1) + line.text.trim();
    else text += ` ${line.text.trim()}`;
    last = line;
  }
  return text;
}
