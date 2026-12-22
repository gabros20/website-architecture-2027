// pnpm fonts:hu: cuts the per-family Hungarian files in src/assets/fonts/ from Fontsource's latin-ext subsets.
// They carry only ő ű Ő Ű, the letters Hungarian needs outside latin; astro.config.ts declares them after the
// latin-ext face so Hungarian pages fetch about 2.5 KB per family instead of 34–86 KB. Run after upgrading a
// @fontsource-variable package. Needs fonttools (pip install fonttools brotli); pnpm fonts:check verifies coverage.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const HUNGARIAN = 'U+0150,U+0151,U+0170,U+0171';
for (const family of ['inter', 'fraunces']) {
  const input = join(root, `node_modules/@fontsource-variable/${family}/files/${family}-latin-ext-wght-normal.woff2`);
  const output = join(root, `src/assets/fonts/${family}-hu-wght-normal.woff2`);
  execFileSync('pyftsubset', [input, `--unicodes=${HUNGARIAN}`, '--layout-features=*', '--flavor=woff2', `--output-file=${output}`], { stdio: 'inherit' });
  console.log(`✔ ${output.slice(root.length + 1)}`);
}
