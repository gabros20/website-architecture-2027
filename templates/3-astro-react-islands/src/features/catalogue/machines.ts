import hungarian from "../../data/tools.hu.json";

/** The machines of a file, each with its Hungarian text. Astro only warns about an id that is there twice, and then the
 * last one wins: a page with somebody else's price. So that stops the build. */
export function machines(json: string) {
  const all = JSON.parse(json) as { id: keyof typeof hungarian }[];
  const twice = all.find(({ id }, i) => all.findIndex((other) => other.id === id) !== i);
  if (twice) throw new Error(`Two machines have the id "${twice.id}"`);
  return all.map((machine) => ({ ...machine, hu: hungarian[machine.id] }));
}
