// pnpm fonts:check: every self-hosted font family in the build covers the characters our languages need.
// Reads the @font-face rules Astro writes into the pages, opens each WOFF2 file with fontkit, and checks that
// each required character is in a file whose unicode-range includes it. Run after pnpm build.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as fontkit from 'fontkit';

const root = process.cwd();
const dist = join(root, 'dist');
// Hungarian accented letters (both cases), typographic quotes and dashes, plus English quotes
const REQUIRED = 'áéíóöőúüűÁÉÍÓÖŐÚÜŰ„”“’–—…';

function* htmlFiles(dir: string): Generator<string> {
  for (const n of readdirSync(dir)) {
    const abs = join(dir, n);
    if (statSync(abs).isDirectory()) yield* htmlFiles(abs);
    else if (n.endsWith('.html')) yield abs;
  }
}

const faces = new Map<string, Array<{ file: string; ranges: Array<[number, number]> }>>();
for (const abs of htmlFiles(dist)) {
  for (const m of readFileSync(abs, 'utf8').matchAll(/@font-face\{([^}]*)\}/g)) {
    const family = /font-family:"([^"]+)"/.exec(m[1])?.[1];
    const url = /url\("([^"]+\.woff2)"\)/.exec(m[1])?.[1];
    if (!family || !url) continue; // fallback faces use local()
    const ranges = (/unicode-range:([^;]+)/.exec(m[1])?.[1] ?? 'U+0-10FFFF').split(',').map((r) => {
      const [a, b] = r.trim().replace(/^U\+/i, '').split('-');
      return [parseInt(a, 16), parseInt(b ?? a, 16)] as [number, number];
    });
    const list = faces.get(family) ?? [];
    if (!list.some((f) => f.file === url)) list.push({ file: url, ranges });
    faces.set(family, list);
  }
}

let failures = 0;
if (!faces.size) { console.log('✖ no @font-face rules found in dist/: run pnpm build first'); process.exit(1); }
for (const [family, files] of faces) {
  const missing: string[] = [];
  for (const ch of REQUIRED) {
    const cp = ch.codePointAt(0)!;
    const ok = files.some(({ file, ranges }) => {
      if (!ranges.some(([a, b]) => cp >= a && cp <= b)) return false;
      const path = join(dist, file);
      if (!existsSync(path)) return false;
      const font = fontkit.create(readFileSync(path)) as fontkit.Font;
      return font.hasGlyphForCodePoint(cp);
    });
    if (!ok) missing.push(ch);
  }
  if (missing.length) failures++;
  console.log(`${missing.length ? '✖' : '✔'} ${family.replace(/-[0-9a-f]{16}$/, '')}: ${files.length} file(s)${missing.length ? `, missing ${missing.join(' ')}` : ', covers Hungarian and English typography'}`);
}
process.exit(failures ? 1 : 0);
