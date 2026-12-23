import { locales, localize } from "../words/index.ts";
import type { Context } from "../router.tsx";
import { brand } from "./brand.ts";

interface Page {
  /** From head({ matches }): the root route knows the public address. */
  matches: readonly { loaderData?: unknown }[];
  /** The match of the page: it knows the language. */
  match: { context: Context };
  /** Without a language prefix. */
  path: string;
  title: string;
  description: string;
}

/** "Sign in | Name of the product". */
export const titled = (title: string) => `${title} | ${brand}`;

/** The title of a page that no search engine lists. */
export const unlisted = (title: string) => ({
  meta: [{ title: titled(title) }, { name: "robots", content: "noindex" }],
});

/** public/share.png, and share.de.png for German. */
const shareOf = (locale: string) => (locale === "en" ? "/share.png" : `/share.${locale}.png`);

/** The title, description, canonical link, other languages and share tags of one public page. */
export function seo({ matches, match, path, title: own, description }: Page) {
  // The front page says the whole title itself.
  const title = path === "/" ? own : titled(own);
  const site = (matches[0]?.loaderData as { site: string } | undefined)?.site ?? "";
  const { locale, words } = match.context;
  const url = site + localize(path, locale);
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: url },
      { property: "og:locale", content: words.intl.replace("-", "_") },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:image", content: site + shareOf(locale) },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "canonical", href: url },
      ...locales.map((other) => ({ rel: "alternate", hrefLang: other, href: site + localize(path, other) })),
      { rel: "alternate", hrefLang: "x-default", href: site + path },
    ],
  };
}
