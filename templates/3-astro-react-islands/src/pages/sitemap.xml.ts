import { getCollection } from "astro:content";
import type { APIRoute } from "astro";
import { href, langs } from "../i18n/index.ts";

export const GET: APIRoute = async ({ site }) => {
  const paths = ["/", "/plan", "/how-lending-works", ...(await getCollection("tools")).map(({ id }) => `/tools/${id}`)];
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
