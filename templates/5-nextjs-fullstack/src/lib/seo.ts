import type { Metadata } from "next";
import { getLocale, getWords } from "../words/index.ts";
import { locales, localize } from "../words/locales.ts";

/** The title, description, canonical link, other languages and share tags of one public page. `path` has no language. */
export async function seo(page: { path: string; title: string; description: string }): Promise<Metadata> {
  const [locale, { intl }] = await Promise.all([getLocale(), getWords()]);
  const { path, title, description } = page;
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
      images: `/share${locale === "en" ? "" : `.${locale}`}.png`,
    },
    twitter: { card: "summary_large_image" },
  };
}
