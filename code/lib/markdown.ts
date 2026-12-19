// Markdown twins for outside agents (same URL + .md), generated from the same content files.
import type { Content, Work } from './content.ts';
import type { Page } from '../schema/page.ts';

const loc = (v: Record<string, string>, l: string) => v[l] ?? '';

export function pageToMarkdown(page: Page, content: Content, locale: string): string {
  const out: string[] = [`# ${page.title}`, '', page.seo.description, ''];
  for (const s of page.sections) {
    switch (s.type) {
      case 'hero': out.push(`## ${s.heading}`, '', s.lede ?? '', ''); break;
      case 'text': if (s.heading) out.push(`## ${s.heading}`, ''); out.push(...s.paragraphs.flatMap((p) => [p, ''])); break;
      case 'featured-work':
      case 'work-grid': {
        if (s.type === 'featured-work') out.push(`## ${s.heading}`, '');
        for (const w of content.works) if (w.prose[locale] && w.meta.status === 'published') out.push(`- ${w.prose[locale].title}: ${w.prose[locale].summary}`);
        out.push('');
        break;
      }
      case 'turntable': out.push(`## ${s.heading}`, '', s.caption, '', s.alt, ''); break;
      case 'photograph': {
        const image = content.media.items.find((item) => item.id === s.media);
        if (image) out.push(image.alt[locale], '');
        break;
      }
      case 'cta': {
        const c = content.ctas.items.find((x) => x.id === s.cta);
        if (c) out.push(`## ${loc(c.heading, locale)}`, '', loc(c.text, locale), '');
        break;
      }
      case 'contact': out.push(`## ${s.heading}`, '', ...s.paragraphs, '', `- ${s.email}`, s.address ? `- ${s.address}` : '', ''); break;
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** Case-study body: allow-listed components become plain Markdown (quotes) or are dropped (media, scenes). */
export function workToMarkdown(work: Work, locale: string): string {
  const prose = work.prose[locale];
  const body = prose.body
    .replace(/<Quote(?:\s+by="([^"]*)")?\s*>([\s\S]*?)<\/Quote>/g, (_, by, text) => `> ${text.trim()}${by ? `\n>\n> — ${by}` : ''}`)
    .replace(/^<[A-Z][^\n]*\/>\s*$/gm, '')
    .replace(/\n{3,}/g, '\n\n');
  return `# ${prose.title}\n\n${prose.summary}\n\n${body.trim()}\n`;
}
