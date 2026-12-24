// Every sentence a visitor reads. One language is a line in locales.ts, its words files, and a line here. See AGENTS.md.
import { useRouter } from "@tanstack/react-router";
import { en } from "./en.ts";
import type { Locale } from "./locales.ts";

export * from "./locales.ts";

export type Words = typeof en;
export type Problem = keyof Words["problems"];

/** Another language is loaded only when a page in it is asked for, so English visitors never download it. */
const load: Record<Locale, () => Words | Promise<Words>> = {
  en: () => en,
  hu: async () => (await import("./hu.ts")).hu, // hungarian
};

export const loadWords = async (locale: Locale): Promise<Words> => load[locale]();

/** The words of the page's language. */
export const useWords = () => useRouter().options.context.words;

/** The sentence for a problem code. Anything unknown, such as a browser's own message, gets the general one. */
export const problem = (words: Words, code: unknown): string => {
  const key = code instanceof Error ? code.message : String(code);
  return Object.hasOwn(words.problems, key) ? words.problems[key as Problem] : words.problems.failed;
};

const inEuros = (language: string) =>
  new Intl.NumberFormat(language, {
    style: "currency",
    currency: "EUR",
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 0,
  });
/** Kept, because making one is slow and using it is not. */
const formats = new Map<string, Intl.NumberFormat>();

export function money(words: Words, euros: number) {
  const format = formats.get(words.intl) ?? inEuros(words.intl);
  formats.set(words.intl, format);
  return format.format(euros);
}
