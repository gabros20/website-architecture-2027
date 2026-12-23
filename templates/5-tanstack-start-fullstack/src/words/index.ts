// The languages of the site. English has no prefix, every other language lives under /<code>/, same slugs.
// One language is one entry in `others`, one in `names`, and its words files. See AGENTS.md.
import { useRouter } from "@tanstack/react-router";
import { en } from "./en.ts";

export type Words = typeof en;
export type Problem = keyof Words["problems"];

/** Loaded only when a page in that language is asked for, so English visitors never download it. */
const others = { hu: async (): Promise<Words> => (await import("./hu.ts")).hu };

export type Locale = "en" | keyof typeof others;
export const locales = ["en", ...Object.keys(others)] as Locale[];
/** What the switch calls each language: in that language. */
export const names: Record<Locale, string> = { en: "English", hu: "Magyar" };

export const loadWords = async (locale: Locale): Promise<Words> => (locale === "en" ? en : others[locale]());

const prefix = new RegExp(`^/(${Object.keys(others).join("|")})(?=/|$)/*`);

export const localeOf = (pathname: string) => (prefix.exec(pathname)?.[1] ?? "en") as Locale;
/** "/hu/tools" → "/tools": the address the routes know. It never returns "//…", which would be another site. */
export const delocalize = (pathname: string) => pathname.replace(prefix, "/");
/** "/tools" → "/hu/tools". */
export const localize = (path: string, locale: Locale) => (locale === "en" ? path : `/${locale}${path}`);

/** The words of the page's language. */
export const useWords = () => useRouter().options.context.words;

/** The sentence for a problem code. Anything unknown, such as a browser's own message, gets the general one. */
export const problem = (words: Words, code: unknown): string => {
  const key = code instanceof Error ? code.message : String(code);
  return Object.hasOwn(words.problems, key) ? words.problems[key as Problem] : words.problems.failed;
};

/** A sample machine in the page's language. A machine of your own shows what the database says. */
export const machine = <T extends { id: string; name: string; note: string }>(words: Words, tool: T): T => ({
  ...tool,
  ...words.machines[tool.id],
});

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
