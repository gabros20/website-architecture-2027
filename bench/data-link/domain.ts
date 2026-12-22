// The same small job behind every link: list equipment, and book one for a day. A day can be taken once.
export interface Item { id: string; name: string; kind: string; free: boolean }

const items: Item[] = Array.from({ length: 40 }, (_, i) => ({ id: `item-${i}`, name: `Item number ${i}`, kind: i % 2 ? "press" : "cutter", free: i % 3 > 0 }));
const taken = new Set<string>();

export const list = (kind?: string): Item[] => (kind ? items.filter((i) => i.kind === kind) : items);

/** Null when somebody has that day already. */
export function book(id: string, day: string): { id: string; day: string } | null {
  const key = `${id}/${day}`;
  if (taken.has(key)) return null;
  taken.add(key);
  return { id, day };
}

/** What every client must be able to do. "taken" has to arrive as a typed value, not as a text to compare. */
export interface Client {
  list(kind?: string): Promise<readonly Item[]>;
  book(id: string, day: string): Promise<"booked" | "taken">;
}
