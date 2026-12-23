import { getCollection } from "astro:content"; // example
import type { APIRoute } from "astro";
import { href, langs } from "../words/index.ts";

/** The pages in this folder. The other languages, the 404 and pages with a [parameter] are not one address each. */
const pages = Object.keys(import.meta.glob("./**/*.astro"))
  .map((file) => file.slice(1).replace(/(\/index)?\.astro$/, "") || "/")
  .filter(
    (path) => path !== "/404" && !path.includes("[") && !langs.some((lang) => `${path}/`.startsWith(`/${lang}/`)),
  );

/** The pages with a [parameter]: one line for each collection. A test fails when one is missing. */
const entries: Promise<string[]>[] = [];
entries.push(getCollection("tools").then((tools) => tools.map(({ id }) => `/tools/${id}`))); // example

export const GET: APIRoute = async ({ site }) => {
  const paths = [...pages, ...(await Promise.all(entries)).flat()];
  const address = (lang: (typeof langs)[number], path: string) => new URL(href(lang, path), site).href;
  // Each page once per language, and each entry names all of them.
  const urls = paths
    .flatMap((path) => {
      const all = langs.map((lang) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${address(lang, path)}"/>`);
      return langs.map((lang) => `  <url><loc>${address(lang, path)}</loc>${all.join("")}</url>`);
    })
    .join("\n");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`,
    { headers: { "content-type": "application/xml" } },
  );
};
