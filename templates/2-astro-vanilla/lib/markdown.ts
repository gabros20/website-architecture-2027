// Markdown twins for outside agents (same URL + .md), generated from the same content files.
import type { Content, Work } from './content.ts';
import type { Page } from '../schema/page.ts';
import { resolveFact, budgetValue, formatNumber, formatDate } from './facts.ts';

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
      case 'lab':
        out.push(`## ${s.heading}`, '', ...(s.intro ? [s.intro, ''] : []));
        for (const e of s.effects) out.push(`- **${e.title}.** ${e.text}`);
        out.push('');
        break;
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
      case 'figures': {
        out.push(`## ${s.heading}`, '');
        if (s.intro) out.push(s.intro, '');
        for (const item of s.items) {
          const f = resolveFact(content, item.fact, locale);
          const budget = item.budget ? `; ${content.strings[locale]?.budget ?? 'budget'} ${formatNumber(budgetValue(content.root, item.budget), locale)} KB` : '';
          out.push(`- ${item.label}: ${f.text}${f.unit && ` ${f.unit}`} (${f.source.split('#')[0]}, ${formatDate(f.asOf, locale)}${budget})`);
        }
        out.push('');
        if (s.note) out.push(s.note, '');
        break;
      }
      case 'weigh': {
        // The live row is the reader's own browser: a Markdown twin has none, so it lists the build facts.
        out.push(`## ${s.heading}`, '');
        if (s.intro) out.push(s.intro, '');
        const value = (id: string) => { const f = resolveFact(content, id, locale); return `${f.text}${f.unit && ` ${f.unit}`}`; };
        for (const c of s.charts) {
          out.push(`### ${c.title}`, '');
          if (c.facts?.length) out.push(`- ${s.here}: ${c.facts.map(value).join(' + ')}`);
          for (const o of c.others) out.push(`- ${o.label}: ${value(o.fact)}`);
          out.push('');
          if (c.legend) out.push(c.legend, '');
        }
        if (s.note) out.push(s.note, '');
        break;
      }
      case 'compare': {
        out.push(`## ${s.heading}`, '');
        if (s.intro) out.push(s.intro, '');
        out.push(`| |${s.series.map((x) => ` ${x.label} |`).join('')}`, `| --- |${s.series.map(() => ' --- |').join('')}`);
        for (const row of s.rows) {
          out.push(`| ${row.label} |${row.facts.map((id) => { const f = resolveFact(content, id, locale); return ` ${f.text}${f.unit && ` ${f.unit}`} |`; }).join('')}`);
        }
        out.push('');
        if (s.note) out.push(s.note, '');
        break;
      }
      case 'ledger': {
        out.push(`## ${s.heading}`, '');
        if (s.intro) out.push(s.intro, '');
        for (const row of s.rows) out.push(`- **${row.term}**: ${row.text}${row.proof ? ` ${row.proof}` : ''}${row.ref ? ` \`${row.ref}\`` : ''}`);
        out.push('');
        break;
      }
      case 'multiply': {
        out.push(`## ${s.heading}`, '', `**${s.works.label}.** ${s.works.text}`, '', `**${s.breaks.label}.** ${s.breaks.text}`, '', `- ${s.byHand}`, `- ${s.shared}`, '');
        break;
      }
      case 'ladder': {
        const title = (id: string) => content.works.find((w) => w.id === id)?.prose[locale]?.title ?? id;
        out.push(`## ${s.heading}`, '', s.intro, '');
        s.questions.forEach((q, i) => out.push(`${i + 1}. ${q.text} ${s.yes}: ${title(q.work)}`));
        out.push(`${s.questions.length + 1}. ${s.no}: ${title(s.otherwise)}`, '');
        if (s.notReasons) out.push(`**${s.notReasons.label}:** ${s.notReasons.items.join(', ')}`, '');
        break;
      }
      case 'path': {
        out.push(`## ${s.heading}`, '', s.intro, '');
        s.steps.forEach((step, i) => out.push(`${i}. **${step.title}.** ${step.text} (${step.figure})`));
        out.push('', s.caption, '');
        break;
      }
      case 'rail': {
        out.push(`## ${s.heading}`, '');
        s.steps.forEach((step, i) => out.push(`${i + 1}. **${step.title}**${step.code ? `: \`${step.code}\`` : ''}${step.text ? `. ${step.text}` : ''}`));
        out.push('');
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
  const facts = (work.meta.facts ?? []).map((f) => `- ${f.label[locale] ?? ''}: ${f.value[locale] ?? ''}`);
  return `# ${prose.title}\n\n${prose.summary}\n\n${facts.length ? `${facts.join('\n')}\n\n` : ''}${body.trim()}\n`;
}
