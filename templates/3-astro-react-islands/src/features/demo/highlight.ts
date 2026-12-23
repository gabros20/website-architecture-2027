// Colours the code a page quotes. Not a parser: it looks at one piece at a time, which is enough for a short excerpt.
// The colours are in DESIGN.md (code-*). No lookbehind in the pattern: Safari before 16.4 can't read it.
const TOKEN = new RegExp(
  [
    /(\/\/.*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->)/, // comment
    /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/(?![*/\s>])(?:\\.|\[[^\]\n]*\]|[^/\\\n[])+\/[a-z]*(?=[),.;]))/, // string, regular expression
    /(`(?:\\.|[^`\\])*`)/, // template
    /<\/?([A-Za-z][\w.-]*)/, // tag
    /([A-Za-z][\w:-]*(?==["{]))/, // attribute
    /(=>|[=!]==?|=(?=\s)|\?\?|&&|\|\||\.{3})/, // operator
    /[\w$]+(?:'[a-z]+|<(?!\/))?/, // word
  ]
    .map((part) => part.source)
    .join("|"),
  "g",
);
const KEYWORDS = new Set(
  "as async await break case catch class const continue default else export extends finally for function if import in instanceof interface keyof let new of return satisfies static super switch throw try type typeof while".split(
    " ",
  ),
);
const VALUE = /^(\d.*|true|false|null|undefined|this|[A-Z][A-Z\d_]+)$/;

/** `at` is where the piece starts in the code. */
export type Piece = {
  kind: "" | "comment" | "string" | "tag" | "value" | "key" | "call";
  text: string;
  at: number;
};

/** The code in order, cut into pieces. Put together, they are the code again. */
export function highlight(code: string): Piece[] {
  // Between tags there is prose, where "for" and "in" are ordinary words.
  const markup = code.trimStart().startsWith("<");
  const pieces: Piece[] = [];
  let at = 0;
  const add = (kind: Piece["kind"], text: string) => {
    const last = pieces.at(-1);
    if (last?.kind === kind) last.text += text;
    else if (text) pieces.push({ kind, text, at });
    at += text.length;
  };
  const word = (text: string, before: string, after: string): Piece["kind"] => {
    // promise.catch() and { default: 1 } are names. A spread (...this) is not a name after a dot.
    const name = /(^|[^.])\.$/.test(before) || after === ":";
    if (!markup && !name && KEYWORDS.has(text)) return "key";
    if (!name && VALUE.test(text)) return "value";
    return after === "(" ? "call" : "";
  };
  const walk = (part: string) => {
    let end = 0;
    for (const match of part.matchAll(TOKEN)) {
      const [text, comment, string, template, tag, attribute, operator] = match;
      add("", part.slice(end, match.index));
      end = match.index + text.length;
      if (comment) add("comment", text);
      else if (string) add("string", text);
      else if (template)
        for (const piece of template.split(/(\$\{[^}]*\})/)) {
          if (piece.startsWith("${")) walk(piece);
          else add("string", piece);
        }
      else if (tag) {
        add("", text.slice(0, -tag.length));
        add("tag", tag);
      } else if (attribute) add("value", text);
      else if (operator) add(markup ? "" : "key", text);
      else add(word(text, part.slice(Math.max(0, match.index - 2), match.index), part[end] ?? ""), text);
    }
    add("", part.slice(end));
  };
  walk(code);
  return pieces;
}
