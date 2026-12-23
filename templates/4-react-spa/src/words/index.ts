// The languages of the app. A "book" is one set of words in every language: English is in the first bundle, Hungarian
// is loaded only by somebody who chooses it. Switching redraws the words and nothing else, so what was typed stays.
import { useSyncExternalStore } from "react";
import { en, type Words } from "./en.ts";

export type Lang = "en" | "hu";
export type { Words };

/** What Intl needs for dates, numbers and money. */
const locales: Record<Lang, string> = { en: "en-GB", hu: "hu-HU" };

let lang: Lang = "en";
const listeners = new Set<() => void>();
const books: (() => Promise<void>)[] = [];

export const getLang = () => lang;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useLang = () => useSyncExternalStore(subscribe, getLang);

/** A hook for components, and a plain function for code outside them, like the title of a route. */
export function book<T>(english: T, hungarian: () => Promise<T>) {
  let hu: T | undefined;
  books.push(async () => {
    hu ??= await hungarian();
  });
  const now = (): T => (lang === "hu" && hu ? hu : english);
  const useBook = (): T => {
    useLang();
    return now();
  };
  return [useBook, now] as const;
}

export const [useWords, wordsNow] = book<Words>(en, async () => (await import("./hu.ts")).hu);

export async function setLang(next: Lang): Promise<void> {
  if (next === "hu") await Promise.all(books.map((load) => load()));
  lang = next;
  document.documentElement.lang = next;
  for (const listener of listeners) listener();
}

const isLang = (value: unknown): value is Lang => value === "en" || value === "hu";

export function remember(choice: Lang): void {
  try {
    localStorage.setItem("lang", choice);
  } catch {}
}

/**
 * The language of this visit: ?lang=, then the remembered choice, then English. ?lang= is taken out of the address
 * here, before the router reads it, so that an old link cannot undo a later switch.
 */
export function startLang(): Lang {
  const url = new URL(location.href);
  const asked = url.searchParams.get("lang");
  if (asked !== null) {
    url.searchParams.delete("lang");
    history.replaceState(history.state, "", url);
  }
  if (isLang(asked)) {
    remember(asked);
    return asked;
  }
  try {
    const kept = localStorage.getItem("lang");
    if (isLang(kept)) return kept;
  } catch {}
  return "en";
}

/** One for each language, kept: making a formatter is slow and using it is not. A long table has thousands of dates. */
const each = <T>(make: (locale: string) => T): Record<Lang, T> => ({ en: make(locales.en), hu: make(locales.hu) });
const inEuros = each(
  (locale) => new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }),
);
const days = each((locale) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }));

export const euros = (value: number) => inEuros[lang].format(value);

/** A calendar day, YYYY-MM-DD. */
export const day = (date: string) => days[lang].format(new Date(date));

export const number = (value: number, digits = 0) =>
  value.toLocaleString(locales[lang], { minimumFractionDigits: digits, maximumFractionDigits: digits });
