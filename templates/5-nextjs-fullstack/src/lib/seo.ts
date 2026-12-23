import type { Metadata } from "next";
import { getLocale, getWords } from "../words/index.ts";
import { locales, localize } from "../words/locales.ts";
import { brand } from "./brand.ts";

/** "Sign in | Name of the product". */
export const titled = (title: string) => `${title} | ${brand}`;

/** The title of a page that no search engine lists. */
export const unlisted = (title: string): Metadata => ({ title: titled(title), robots: "noindex" });

/** public/share.png, and share.de.png for German. */
const shareOf = (locale: string) => (locale === "en" ? "/share.png" : `/share.${locale}.png`);

/** The title, description, canonical link, other languages and share tags of one public page. `path` has no language. */
export async function seo(page: { path: string; title: string; description: string }): Promise<Metadata> {
  const [locale, { intl }] = await Promise.all([getLocale(), getWords()]);
  const { path, description } = page;
  // The front page says the whole title itself.
  const title = path === "/" ? page.title : titled(page.title);
  const url = localize(path, locale);
  return {
    title,
    description,
    alternates: {
      canonical: url,
      languages: { ...Object.fromEntries(locales.map((l) => [l, localize(path, l)])), "x-default": path },
    },
    openGraph: {
      type: "website",
      url,
      locale: intl.replace("-", "_"),
      title,
      description,
      images: shareOf(locale),
    },
    twitter: { card: "summary_large_image" },
  };
}
