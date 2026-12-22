import { getRelativeLocaleUrl } from "astro:i18n";
import { en, type Words } from "./en.ts";
import { hu } from "./hu.ts";

export const words = { en, hu } satisfies Record<string, Words>;
export type Lang = keyof typeof words;
export const langs = Object.keys(words) as Lang[];

/** Astro.currentLocale as a language we have words for. */
export const asLang = (locale: string | undefined): Lang => langs.find((lang) => lang === locale) ?? "en";

/** The address of a page in one language: href("hu", "/plan") is "/hu/plan". */
export const href = (lang: Lang, path: string) => getRelativeLocaleUrl(lang, path.replace(/^\//, ""));

type Text = { name: string; note: string };

/** A machine's name and note. English is at the top of each entry, the other languages sit under their code. */
export const textOf = (tool: Text & Record<Exclude<Lang, "en">, Text>, lang: Lang): Text =>
  lang === "en" ? tool : tool[lang];
