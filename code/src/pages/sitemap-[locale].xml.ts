import type { APIRoute } from 'astro';
import { routes, site } from '../lib/site.ts';
import { absolute } from '../../lib/routes.ts';

export function getStaticPaths() {
  return site.locales.map((locale) => ({ params: { locale } }));
}

export const GET: APIRoute = ({ params }) => {
  const entries = routes.entries.filter((e) => e.locale === params.locale);
  const urls = entries.map((e) => {
    const alts = Object.entries(e.alternates)
      .map(([l, p]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${absolute(site.origin, p)}"/>`).join('\n');
    return `  <url>\n    <loc>${absolute(site.origin, e.path)}</loc>\n${alts}\n  </url>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
