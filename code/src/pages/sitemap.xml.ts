import type { APIRoute } from 'astro';
import { site } from '../lib/site.ts';

export const GET: APIRoute = () => {
  const items = site.locales.map((l) => `  <sitemap><loc>${site.origin}/sitemap-${l}.xml</loc></sitemap>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</sitemapindex>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
