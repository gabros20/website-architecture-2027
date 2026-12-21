import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';

// The meter is a page-tier script: it counts towards "JavaScript before interaction" on every page that shows a
// live figure or a scene bill, so it has its own ceiling (docs/decisions/0011-dogfood-site.md): 3 KB brotli for
// the collector and the renderer together. Measured on the source with comments and indentation removed, names
// kept: a build minifies further, so this overstates the shipped size and a pass here is a pass there.
const CAP_KB = 3;
const files = ['motion/probe.js', 'elements/site-meter.js'];

const strip = (src: string) => src
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')
  .replace(/^\s+/gm, '')
  .replace(/\n+/g, '\n');

test(`the meter (${files.join(' + ')}) stays within ${CAP_KB} KB brotli`, () => {
  const src = files.map((f) => strip(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'))).join('\n');
  const kb = brotliCompressSync(Buffer.from(src), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length / 1024;
  assert.ok(kb <= CAP_KB, `meter is ${kb.toFixed(2)} KB brotli, over its ${CAP_KB} KB cap`);
});
