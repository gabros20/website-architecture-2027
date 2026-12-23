// Colours the code a page quotes. Not a parser: it knows comments, strings, tags and keywords, which is enough for a
// short excerpt. The colours are in explain.css. No lookbehind in the pattern: Safari before 16.4 can't read it.
const TOKEN =
  /(\/\/.*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(<\/?[A-Za-z][\w.-]*)|[\w$]+(?:'[a-z]+|<(?!\/))?/g;
const KEYWORDS = new Set(
  "as async await break case catch class const continue default else export extends false finally for function if import in instanceof interface let new null of return satisfies static super switch this throw true try type typeof undefined while".split(
    " ",
  ),
);

/** `at` is where the piece starts in the code. */
export type Piece = { kind: "" | "comment" | "string" | "key"; text: string; at: number };

/** The code in order, cut into pieces. Put together, they are the code again. */
export function highlight(code: string): Piece[] {
  // Between tags there is prose, where "for" and "in" are ordinary words.
  const markup = code.trimStart().startsWith("<");
  const pieces: Piece[] = [];
  let end = 0;
  const add = (kind: Piece["kind"], text: string) => {
    const last = pieces.at(-1);
    if (last?.kind === kind) last.text += text;
    else if (text) pieces.push({ kind, text, at: end });
    end += text.length;
  };
  for (const match of code.matchAll(TOKEN)) {
    const [text, comment, string, tag] = match;
    add("", code.slice(end, match.index));
    // promise.catch() and { default: 1 } are names. A spread (...this) is not a name after a dot.
    const name = /(^|[^.])\.$/.test(code.slice(0, match.index).slice(-2)) || code[match.index + text.length] === ":";
    const key = tag || (!markup && !name && KEYWORDS.has(text));
    add(comment ? "comment" : string ? "string" : key ? "key" : "", text);
  }
  add("", code.slice(end));
  return pieces;
}
