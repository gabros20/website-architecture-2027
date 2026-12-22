// Words for a heading that animates word by word, split at build time so the first frame already has them.
// Splits only on ordinary spaces, tabs and line breaks: a no-break space (U+00A0) or narrow no-break space
// (U+202F) keeps its neighbours in one word, as the typography intends.

export function splitWords(text: string): string[] {
  return text.split(/[ \t\r\n]+/).filter(Boolean);
}
