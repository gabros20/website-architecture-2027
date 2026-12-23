// Every sentence a visitor reads, on the server only: next/root-params stops the build when the browser would load it.
// A component that runs in the browser gets the few sentences it shows as props.
import { notFound } from "next/navigation";
import { lang } from "next/root-params";
import { en } from "./en.ts";
import { hu } from "./hu.ts";
import { locales, type Locale } from "./locales.ts";

export type Words = typeof en;
export type Problem = keyof Words["problems"];

const all: Record<Locale, Words> = { en, hu };

/** The language of this page: the first part of the address, which src/proxy.ts fills in. */
export async function getLocale(): Promise<Locale> {
  const locale = (await lang()) as Locale;
  if (!locales.includes(locale)) notFound();
  return locale;
}

/** The words of this page's language. Works in pages, layouts, metadata and Server Components, not in actions. */
export const getWords = async () => all[await getLocale()];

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
