import type { APIRoute } from 'astro';
import { routes, site } from '../lib/site.ts';
import { absolute, markdownTwinPath } from '../../lib/routes.ts';

export const GET: APIRoute = () => {
  const lines = [`# ${site.name[site.defaultLocale]}`, '', `> ${site.name.en ?? ''}: pages per language, each with a Markdown version.`, ''];
  for (const locale of site.locales) {
    lines.push(`## ${site.localeNames[locale]}`, '');
    for (const e of routes.entries.filter((x) => x.locale === locale)) {
      lines.push(`- [${e.title}](${absolute(site.origin, markdownTwinPath(e.path))})`);
    }
    lines.push('');
  }
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
