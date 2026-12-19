// Typography is typed in the source (Sätteri's smart punctuation can only produce English quotes).
// Hungarian: „…” and a spaced en dash (–). English: “…” and an em dash (—).
export type TypoIssue = { message: string; index: number };

const OPENING: Record<string, string> = { hu: '„', en: '“' };

export function typographyIssues(text: string, locale: string): TypoIssue[] {
  const out: TypoIssue[] = [];
  const want = OPENING[locale] ?? '“';
  for (const m of text.matchAll(/"/g)) {
    out.push({ index: m.index!, message: `straight double quote; use ${want}…” in ${locale} text` });
  }
  for (const m of text.matchAll(/(?<!-)--(?!-)/g)) {
    out.push({ index: m.index!, message: locale === 'hu' ? 'use a spaced en dash ( – ) instead of --' : 'use an em dash (—) instead of --' });
  }
  if (locale === 'hu') {
    for (const m of text.matchAll(/“/g)) out.push({ index: m.index!, message: 'English opening quote “ in Hungarian text; use „' });
  }
  if (locale === 'en') {
    for (const m of text.matchAll(/„/g)) out.push({ index: m.index!, message: 'Hungarian opening quote „ in English text; use “' });
  }
  return out;
}
