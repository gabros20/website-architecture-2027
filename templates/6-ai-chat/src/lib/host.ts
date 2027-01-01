/** The host of a link that has to stand beside its words, because they don't say it. Words of a model may come from the page
 * of a stranger: "bank.example" can lead anywhere, and so can "evil.example/bank.example". Only words that are this very
 * address need nothing beside them. */
export function hostBeside(words: string, { host: full }: URL) {
  const host = full.replace(/^www\./, "");
  const said = words.trim().replace(/^(https?:\/\/)?(www\.)?/i, "");
  const isSaid = said.toLowerCase().startsWith(host) && /^([/?#]|$)/.test(said.slice(host.length));
  return isSaid ? "" : host;
}
