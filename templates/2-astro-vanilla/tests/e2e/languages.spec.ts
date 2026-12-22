// Two languages: every page opens with its own `lang`, the switch leads to the same page in the other one,
// and no English sentence from the content files shows up on a Hungarian page.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';
import { content, routes, site } from './helpers.ts';

for (const entry of routes.entries) {
  test(`${entry.path}: its language, and the switch to the same page`, async ({ page }) => {
    expect((await page.goto(entry.path))!.ok()).toBe(true);
    await expect(page.locator('html')).toHaveAttribute('lang', entry.locale);
    for (const other of site.locales.filter((l) => l !== entry.locale)) {
      const twin = entry.alternates[other];
      if (!twin) continue;
      const link = page.getByRole('navigation', { name: content.strings[entry.locale].languageSwitch }).getByRole('link');
      await expect(link).toHaveAttribute('href', twin);
      await link.click();
      await expect(page).toHaveURL((url) => url.pathname === twin);
      await expect(page.locator('html')).toHaveAttribute('lang', other);
    }
  });
}

/** Every string of one language in the content files: `<locale>.json`, `<locale>.mdx` and `{ "hu": …, "en": … }` pairs. */
function words(locale: string, dir = join(content.root, 'content')): string[] {
  const inside = (v: unknown, own: boolean): string[] => typeof v === 'string' ? (own ? [v] : [])
    : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => inside(x, own || k === locale)) : [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
    const path = join(dir, f.name);
    if (f.isDirectory()) return words(locale, path);
    if (f.name === 'glossary.json') return [];
    if (f.name === `${locale}.mdx`) return readFileSync(path, 'utf8').split('\n')
      .map((line) => line.replace(/^(title|summary|\s+description):\s*|^(#+|-)\s+/, '').replace(/^"(.*)"$/, '$1').replaceAll('`', ''));
    return f.name.endsWith('.json') ? inside(JSON.parse(readFileSync(path, 'utf8')), f.name === `${locale}.json`) : [];
  });
}

test('no English sentence shows up on a Hungarian page', async ({ page }) => {
  const sentences = (list: string[]) => list.flatMap((s) => s.split(/(?<=[.?!])\s+/)).map((s) => s.trim());
  const hungarian = words('hu').join('\n');
  // Four words or more, so that names, commands and file paths do not count.
  const english = [...new Set(sentences(words('en')))].filter((s) => s.split(/\s+/).length >= 4 && !hungarian.includes(s) && !s.startsWith('<'));
  expect(english.length).toBeGreaterThan(5);
  for (const entry of routes.entries.filter((e) => e.locale === 'hu')) {
    await page.goto(entry.path);
    const shown = await page.evaluate(() => [document.title, document.body.textContent,
      ...[...document.querySelectorAll('meta[name="description"], [aria-label], [alt], [title], [placeholder]')]
        .flatMap((el) => ['content', 'aria-label', 'alt', 'title', 'placeholder'].map((a) => el.getAttribute(a)))].join('\n'));
    const text = shown.replace(/\s+/g, ' ');
    expect(english.filter((s) => text.includes(s)), entry.path).toEqual([]);
  }
});
