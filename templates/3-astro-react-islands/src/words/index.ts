import { getRelativeLocaleUrl } from "astro:i18n";
import { en, type Words } from "./en.ts";
import { hu } from "./hu.ts";

export const words = { en, hu } satisfies Record<string, Words>;
export type Lang = keyof typeof words;
export const langs = Object.keys(words) as Lang[];

/** Astro.currentLocale as a language we have words for. */
export const asLang = (locale: string | undefined): Lang => langs.find((lang) => lang === locale) ?? "en";

/** The address of a page in one language: href("hu", "/about") is "/hu/about". */
export const href = (lang: Lang, path: string) => getRelativeLocaleUrl(lang, path.replace(/^\//, ""));
