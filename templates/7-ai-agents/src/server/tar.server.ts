export interface Entry {
  path: string;
  content: Uint8Array | string;
  /** Unix rights, such as 0o755 for something that runs. */
  mode?: number;
}

/**
 * Files as one tar archive, the oldest way to send many at once. Written here because it is a header of 512 bytes for
 * each file. A path longer than its field gets a record of its own (PAX), like every tar does.
 */
export function tarOf(files: Entry[]) {
  const parts: Buffer[] = [];
  const add = (name: string, content: Uint8Array, mode: number, kind: string) => {
    const head = Buffer.alloc(512);
    head.write(name, 0, 100);
    for (const [value, at, size] of [
      [mode, 100, 8],
      [0, 108, 8],
      [0, 116, 8],
      [content.length, 124, 12],
      [0, 136, 12],
    ] as const)
      head.write(`${value.toString(8).padStart(size - 1, "0")}\0`, at);
    head.write(" ".repeat(8), 148);
    head.write(kind, 156);
    head.write("ustar\x0000", 257);
    head.write(
      `${head
        .reduce((sum, byte) => sum + byte, 0)
        .toString(8)
        .padStart(6, "0")}\0 `,
      148,
    );
    parts.push(head, Buffer.from(content), Buffer.alloc((512 - (content.length % 512)) % 512));
  };
  for (const { path, content, mode = 0o644 } of files) {
    if (path.split("/").some((part) => part === ".." || part === "") || path.includes("\0"))
      throw new Error(`Not a path in the folder: ${path}`);
    const bytes = Buffer.from(content as Uint8Array);
    if (Buffer.byteLength(path) > 100 || /[^\x20-\x7E]/.test(path)) add("long", record("path", path), 0o644, "x");
    add(path, bytes, mode, "0");
  }
  return Buffer.concat([...parts, Buffer.alloc(1024)]);
}

/** "27 path=…\n", where 27 counts its own digits too. */
function record(key: string, value: string) {
  const rest = Buffer.byteLength(` ${key}=${value}\n`);
  let size = rest + 1;
  while (rest + `${size}`.length !== size) size = rest + `${size}`.length;
  return Buffer.from(`${size} ${key}=${value}\n`);
}
