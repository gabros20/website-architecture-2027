import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import stylelint from 'stylelint';

test('every primitive colour has an sRGB base and a guarded OKLCH override', () => {
  const css = postcss.parse(readFileSync('styles/tokens.css', 'utf8'));
  const base = new Set<string>();
  const enhanced = new Set<string>();
  css.walkDecls(/^--color-/, (decl) => {
    if (decl.value.startsWith('var(')) return;
    const group = decl.parent!.parent!;
    if (group.type === 'atrule' && group.name === 'supports') {
      assert.match(group.params, /color:\s*oklch\(/);
      assert.match(decl.value, /^oklch\(/);
      assert.ok(base.has(decl.prop), `missing earlier sRGB value for ${decl.prop}`);
      enhanced.add(decl.prop);
    } else {
      assert.match(decl.value, /^#[\da-f]{6}([\da-f]{2})?$/);
      base.add(decl.prop);
    }
  });
  assert.ok(base.size > 0);
  assert.deepEqual(enhanced, base);
});

test('an earlier declaration or unrelated query cannot rescue a deferred value', async () => {
  const { results } = await stylelint.lint({
    codeFilename: 'src/components/Example.astro',
    code: `<style>
      h1 { font-size: var(--step-3); font-size: min(10cqi, var(--step-3)); }
      @supports (display: grid) { a { padding: calc(2svh + var(--gap)); } }
      @supports not (height: 1lvh) { b { --height: 100lvh; } }
      @container (width > 20rem) { a { gap: max(2cqi, var(--gap)); } }
      @supports (height: 1dvh) { @media screen { b { --height: 100dvh; } } }
    </style>`,
  });
  assert.deepEqual(results.flatMap((r) => r.warnings.map((w) => [w.line, w.rule])),
    [2, 3, 4].map((line) => [line, 'site/guard-modern-values']));
});
