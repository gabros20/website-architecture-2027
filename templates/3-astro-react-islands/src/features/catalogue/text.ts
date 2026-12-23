import type { Lang } from "../../words/index.ts";

type Text = { name: string; note: string };

/** A machine's name and note. English is at the top of each entry, the other languages sit under their code. */
export const textOf = (tool: Text & Record<Exclude<Lang, "en">, Text>, lang: Lang): Text =>
  lang === "en" ? tool : tool[lang];
