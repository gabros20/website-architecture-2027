// Markdown twin of every page: /hu/kapcsolat/ → /hu/kapcsolat.md, /hu/ → /hu/index.md
import type { APIRoute } from 'astro';
import { content, routes } from '../lib/site.ts';
import { markdownTwinPath } from '../../lib/routes.ts';
import { pageToMarkdown, workToMarkdown } from '../../lib/markdown.ts';

export function getStaticPaths() {
  return routes.entries.map((entry) => ({
    params: { path: markdownTwinPath(entry.path).replace(/^\//, '').replace(/\.md$/, '') },
    props: { entry },
  }));
}

export const GET: APIRoute = ({ props }) => {
  const { entry } = props as { entry: (typeof routes.entries)[number] };
  const md = entry.kind === 'page'
    ? pageToMarkdown(content.pages.find((p) => p.key === entry.id)!.locales[entry.locale], content, entry.locale)
    : workToMarkdown(content.works.find((w) => w.id === entry.id)!, entry.locale);
  return new Response(md, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
};
