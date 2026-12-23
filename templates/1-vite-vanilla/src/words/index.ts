// Every word a visitor can read, one set per language. English has the plain addresses, the others a folder of
// their own, named like the key here. Every language needs the English keys, so a missing word fails `bun run types`.
import en from "./en.ts";
import hu from "./hu.ts"; // hungarian

export const words = {
  en,
  hu, // hungarian
} satisfies Record<string, Record<keyof typeof en, string>>;
export type Lang = keyof typeof words;
export const languages = Object.keys(words) as Lang[];
