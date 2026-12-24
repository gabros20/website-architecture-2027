/** A place in a file that a tool found. The model quotes it by its number. */
export interface Source {
  n: number;
  title: string;
  page: number;
  file: string;
  at: number;
}

/**
 * The sources in the result of a tool: { "sources": [{ "source": 12, … }] }. A number the model writes becomes a link
 * only when it stands here, so an invented one stays plain text.
 */
export function sourcesIn(ok: boolean, text: string): { sources?: Source[] } {
  if (!ok || !text.startsWith('{"sources":')) return {};
  try {
    const { sources } = JSON.parse(text) as { sources: (Omit<Source, "n"> & { source: number })[] };
    return sources.length
      ? { sources: sources.map(({ source: n, title, page, file, at }) => ({ n, title, page, file, at })) }
      : {};
  } catch {
    return {};
  }
}

/** Splits a text at the numbers it quotes: "Ink costs 4 euros [12, 13]." */
export const splitCites = (text: string) =>
  text.split(/(\[\d+(?:, ?\d+)*\])/).map((part, i) => (i % 2 ? (part.match(/\d+/g) ?? []).map(Number) : part));

/** The sources a text really quotes, each once, in the order a reader meets them. */
export function quoted(text: string, known: Map<number, Source>) {
  const numbers = splitCites(text).flatMap((part) => (typeof part === "string" ? [] : part));
  return [...new Set(numbers)].flatMap((n) => known.get(n) ?? []);
}
