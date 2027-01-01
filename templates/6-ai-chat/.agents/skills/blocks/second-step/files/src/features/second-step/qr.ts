// A QR code for one short text, without a package. Always version 10 with the smallest correction and the first mask: 57
// dots on each side and up to 271 bytes, enough for the address of a secret. The standard is from 2006 and stays as it is.
const SIZE = 57;
const MOST = 271;
/** So many bytes of text in each of the four blocks, and 18 more to correct them. */
const BLOCKS = [68, 68, 69, 69];
const SPARE = 18;
/** What the standard writes beside the corners: correction and mask, and the version. */
const FORMAT = 0b111011111000100;
const VERSION = 0b001010010011010011;

/** Multiplies in the field with 256 elements. */
function times(a: number, b: number) {
  let product = 0;
  for (let bit = 7; bit >= 0; bit -= 1) {
    product = (product << 1) ^ ((product >>> 7) * 0x11d);
    product ^= ((b >>> bit) & 1) * a;
  }
  return product;
}

/** The remainder of a division: with it a camera repairs what it didn't see. */
function spare(block: number[], divisor: number[]) {
  const rest = divisor.map(() => 0);
  for (const byte of block) {
    const factor = byte ^ rest.shift()!;
    rest.push(0);
    divisor.forEach((one, at) => (rest[at]! ^= times(one, factor)));
  }
  return rest;
}

/** Takes a byte of each part in turn, so a stain hits all of them a little and none too much. */
const woven = (parts: number[][]) =>
  Array.from({ length: Math.max(...parts.map((part) => part.length)) }, (_, at) =>
    parts.flatMap((part) => part[at] ?? []),
  ).flat();

const bit = (of: number, at: number) => ((of >>> at) & 1) === 1;

/** Everything that stands in the code, in the order in which it is drawn. */
function bytesOf(text: Uint8Array) {
  const room = BLOCKS.reduce((sum, one) => sum + one, 0);
  // Half a byte says "bytes follow", two say how many, and then everything stands half a byte further.
  const plain = [4, text.length >> 8, text.length & 255, ...text, 0].map((byte, at, all) =>
    at === 0 ? (4 << 4) | (all[1]! >> 4) : ((byte & 15) << 4) | ((all[at + 1] ?? 0) >> 4),
  );
  const all = plain.slice(0, text.length + 3);
  while (all.length < room) all.push((all.length - text.length) % 2 ? 0xec : 0x11);

  const divisor: number[] = Array.from({ length: SPARE }, (_, at) => (at === SPARE - 1 ? 1 : 0));
  for (let root = 1, step = 0; step < SPARE; step += 1, root = times(root, 2))
    for (let at = 0; at < SPARE; at += 1) divisor[at] = times(divisor[at]!, root) ^ (divisor[at + 1] ?? 0);

  let from = 0;
  const blocks = BLOCKS.map((length) => all.slice(from, (from += length)));
  return [...woven(blocks), ...woven(blocks.map((block) => spare(block, divisor)))];
}

/** The dots as the `d` of an SVG path, each one wide, or null when the text is too long. */
export function qr(text: string) {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > MOST) return null;
  const dots: (boolean | undefined)[][] = Array.from({ length: SIZE }, () => Array.from({ length: SIZE }));
  const set = (x: number, y: number, dark: boolean) => {
    if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) dots[y]![x] = dark;
  };
  /** Rings around a middle, dark where `isDark` says so for the distance from it. */
  const rings = (x: number, y: number, reach: number, isDark: (ring: number) => boolean) => {
    for (let dy = -reach; dy <= reach; dy += 1)
      for (let dx = -reach; dx <= reach; dx += 1) set(x + dx, y + dy, isDark(Math.max(Math.abs(dx), Math.abs(dy))));
  };
  for (let at = 0; at < SIZE; at += 1) {
    set(6, at, at % 2 === 0);
    set(at, 6, at % 2 === 0);
  }
  for (const [x, y] of [
    [3, 3],
    [SIZE - 4, 3],
    [3, SIZE - 4],
  ] as const)
    rings(x, y, 4, (ring) => ring !== 2 && ring !== 4);
  for (const [x, y] of [
    [28, 6],
    [6, 28],
    [28, 28],
    [50, 28],
    [28, 50],
    [50, 50],
  ] as const)
    rings(x, y, 2, (ring) => ring !== 1);
  for (let at = 0; at < 15; at += 1) {
    const dark = bit(FORMAT, at);
    // Around the corner at the top left, over the line of dots at 6, and once more at the two others.
    if (at < 8) set(8, at < 6 ? at : at + 1, dark);
    else set(at === 8 ? 7 : 14 - at, 8, dark);
    if (at < 8) set(SIZE - 1 - at, 8, dark);
    else set(8, SIZE - 15 + at, dark);
  }
  set(8, SIZE - 8, true);
  for (let at = 0; at < 18; at += 1) {
    const [far, near] = [SIZE - 11 + (at % 3), Math.floor(at / 3)];
    set(far, near, bit(VERSION, at));
    set(near, far, bit(VERSION, at));
  }

  // Up and down in columns of two, from the right, wherever nothing stands yet.
  const all = bytesOf(bytes);
  let next = 0;
  for (let right = SIZE - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let step = 0; step < SIZE; step += 1)
      for (const x of [right, right - 1]) {
        const y = up ? SIZE - 1 - step : step;
        if (dots[y]![x] !== undefined) continue;
        const dark = bit(all[next >> 3] ?? 0, 7 - (next & 7));
        next += 1;
        set(x, y, dark !== ((x + y) % 2 === 0));
      }
  }
  return dots.flatMap((row, y) => row.flatMap((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : []))).join("");
}
