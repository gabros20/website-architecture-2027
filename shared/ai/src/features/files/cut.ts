/** A piece of a file, small enough to find and to quote. */
export interface Passage {
  /** Counted from 1. */
  page: number;
  /** Where it stands: the headings above it. */
  heading: string;
  text: string;
}

/** About 500 tokens. Longer pieces are about too many things at once, shorter ones lose what they are about. */
const LONGEST = 2000;

/**
 * Cuts a file at its pages and headings, then at paragraphs, and inside a paragraph only when it has to. Pieces don't overlap:
 * in tests of others that cost space and found nothing more. Headings are lines that begin with "#".
 */
export function cut(pages: string[], longest = LONGEST): Passage[] {
  const passages: Passage[] = [];
  let above: string[] = [];
  let now: Passage | undefined;
  const add = (page: number, text: string) => {
    if (now && now.text.length + text.length + 2 > longest) now = undefined;
    if (now) now.text += `\n\n${text}`;
    else passages.push((now = { page, heading: above.filter(Boolean).join(" > "), text }));
  };
  pages.forEach((page, i) => {
    // A passage that ran over two pages would name the wrong one for half of its text.
    now = undefined;
    for (const block of page.replaceAll("\r\n", "\n").split(/\n\s*\n|\n(?=#{1,6} )/)) {
      const [, marks, title = "", rest = ""] = /^(#{1,6}) ([^\n]*)\n?([^]*)$/.exec(block.trim()) ?? [];
      if (marks) {
        above = [...above.slice(0, marks.length - 1), title.trim().slice(0, 200)];
        now = undefined;
      }
      const text = (marks ? rest : block).trim();
      for (const part of text ? shorten(text, longest) : []) add(i + 1, part);
    }
  });
  return passages;
}

/** Cuts one long paragraph after a line, a sentence or a word, whichever comes last before the limit. */
function shorten(text: string, longest: number): string[] {
  const parts: string[] = [];
  let rest = text;
  while (rest.length > longest) {
    const piece = rest.slice(0, longest);
    const ends = [
      piece.lastIndexOf("\n"),
      Math.max(...[". ", "? ", "! "].map((end) => piece.lastIndexOf(end) + 1)),
      piece.lastIndexOf(" "),
    ];
    // Never leave a tiny piece behind only because a line ended early.
    let at = ends.find((end) => end > longest / 2) ?? longest;
    // Not between the two halves of an emoji.
    if (/[\uD800-\uDBFF]/.test(rest[at - 1]!)) at--;
    parts.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  return rest ? [...parts, rest] : parts;
}
