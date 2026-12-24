/** Words that lose their worth when one sign is wrong: numbers, ids, addresses, paths, names of files and variables. */
const exact = (text: string) =>
  (text.match(/\S*[\d@/\\_`]\S*/g) ?? [])
    .map((word) => word.replace(/^[^\p{L}\p{N}$€£/~.#@+-]+|[^\p{L}\p{N}%€$£/]+$/gu, ""))
    .filter((word) => /[\p{L}\p{N}]/u.test(word));

const AROUND = 200;

/** Notes leave things out. This finds the sentences whose exact words are missing there, the newest first when the room
 * is not enough, and gives them back in the order they were said. */
export function missing(said: string[], notes: string, room = 8_000) {
  const known = new Set(exact(notes));
  const lines: string[] = [];
  const sentences = said.flatMap((text) => text.split(/\n+|(?<=[.!?])\s+/));
  for (const sentence of sentences.toReversed()) {
    // The number of a point in a list.
    if (/^\s*\d+[.)]$/.test(sentence)) continue;
    const words = exact(sentence).filter((word) => !known.has(word));
    if (!words.length) continue;
    const start = Math.max(0, Math.min(sentence.indexOf(words[0]!) - AROUND / 2, sentence.length - AROUND));
    const line = sentence.slice(start, start + AROUND).trim();
    room -= line.length;
    if (room < 0) break;
    for (const word of words) known.add(word);
    lines.unshift(line);
  }
  return lines;
}
