import { env } from "../server/env.server.ts";
import { locales, localize, type Locale } from "../words/index.ts";

const at = (path: string, locale: Locale) => env().SITE_URL + localize(path, locale);

/** The answer for search engines: each path in every language, with links to the others. Paths have no language. */
export function sitemap(paths: string[]) {
  const urls = paths
    .flatMap((path) => {
      const others = [...locales.map((l) => [l, at(path, l)]), ["x-default", at(path, "en")]]
        .map(([lang, href]) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${href}"/>`)
        .join("");
      return locales.map((l) => `  <url><loc>${at(path, l)}</loc>${others}</url>`);
    })
    .join("\n");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`,
    { headers: { "content-type": "application/xml", "cache-control": "public, max-age=3600" } },
  );
}
