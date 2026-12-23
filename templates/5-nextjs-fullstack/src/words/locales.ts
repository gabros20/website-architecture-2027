// The languages of the site. English has no prefix, every other language lives under /<code>/, same slugs.
// This file is small enough for the browser. The sentences are in index.ts and stay on the server.

const others = ["hu"] as const;

export type Locale = "en" | (typeof others)[number];
export const locales: readonly Locale[] = ["en", ...others];
/** What the switch calls each language: in that language. */
export const names: Record<Locale, string> = { en: "English", hu: "Magyar" };

const prefix = new RegExp(`^/(${others.join("|")})(?=/|$)/*`);

export const localeOf = (pathname: string) => (prefix.exec(pathname)?.[1] ?? "en") as Locale;
/** "/hu/about" → "/about". It never returns "//…", which would be another site. */
export const delocalize = (pathname: string) => pathname.replace(prefix, "/");
/** "/about" → "/hu/about", and "/" → "/hu". */
export const localize = (path: string, locale: Locale) =>
  locale === "en" ? path : `/${locale}${path.replace(/^\/(?=$|[?#])/, "")}`;
