// The languages of the site. English has no prefix, every other language lives under /<code>/, same slugs.
// This file is small enough for the browser. The sentences are in index.ts and stay on the server.

/** What the switch calls each language: in that language. A new one starts here. */
export const names = {
  en: "English",
  hu: "Magyar", // hungarian
};
export type Locale = keyof typeof names;
export const locales = Object.keys(names) as Locale[];

// (?!) matches nothing: with only English no address has a prefix.
const others = locales.filter((locale) => locale !== "en").join("|") || "(?!)";
const prefix = new RegExp(`^/(${others})(?=/|$)/*`);

/** What an address in a language begins with: nothing in English, "/de" in German. */
const start = (locale: string) => (locale === "en" ? "" : `/${locale}`);

export const localeOf = (pathname: string) => (prefix.exec(pathname)?.[1] ?? "en") as Locale;
/** "/de/about" → "/about". It never returns "//…", which would be another site. */
export const delocalize = (pathname: string) => pathname.replace(prefix, "/");
/** "/about" → "/de/about", and "/" → "/de". */
export const localize = (path: string, locale: Locale) =>
  start(locale) ? start(locale) + path.replace(/^\/(?=$|[?#])/, "") : path;
