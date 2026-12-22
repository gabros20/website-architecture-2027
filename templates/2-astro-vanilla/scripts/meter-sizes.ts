// Writes dist/meter-sizes.json: every built file under /_astro/ and its compressed size in bytes (brotli quality 11
// for text, the file itself for images and fonts, which are compressed already). The page meter
// (motion/probe.js) fetches it only when the browser hides a file's size: Safari reports 0 for files from its
// cache. It is the same measure scripts/budget.ts uses. Runs after astro build (package.json "build").
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';

const dist = 'dist';
const TEXT = /\.(m?js|css|svg|json|txt|html)$/;
const sizes: Record<string, number> = {};
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const file = join(dir, name);
    if (statSync(file).isDirectory()) { walk(file); continue; }
    const url = '/' + relative(dist, file).split(sep).join('/');
    const bytes = readFileSync(file);
    sizes[url] = TEXT.test(name)
      ? brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length
      : bytes.length;
  }
};
walk(join(dist, '_astro'));
writeFileSync(join(dist, 'meter-sizes.json'), JSON.stringify(sizes));
console.log(`✔ meter sizes: ${Object.keys(sizes).length} files in dist/meter-sizes.json`);
