/** A piece of a file for the page: from the line with `from` to the line that closes it again. */
export function quote(file: string, from: string): string {
  const start = file.lastIndexOf("\n", file.indexOf(from)) + 1;
  if (!file.includes(from)) throw new Error(`The page quotes "${from}", which is no longer in the file`);
  const lines = file.slice(start).split("\n");
  const margin = /^\s*/.exec(lines[0]!)![0];
  const end = lines.findIndex(
    (line, i) => i > 0 && line.startsWith(margin) && /^[}\])]/.test(line.slice(margin.length)),
  );
  return lines
    .slice(0, end < 0 ? 1 : end + 1)
    .map((line) => line.slice(margin.length))
    .join("\n");
}
