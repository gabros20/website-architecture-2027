// @ts-check
// Boundary rules. The architecture holds because these fail the build, not because the docs ask nicely.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import astro from 'eslint-plugin-astro';
import globals from 'globals';

const ASTRO = [
  { group: ['astro', 'astro/*', 'astro:*', '@astrojs/*'], message: 'Astro APIs belong in src/ and astro.config.ts only (spec: repository boundary).' },
  { regex: '\\.astro$', message: '.astro components belong in src/ only.' },
];
const ENGINES = [
  { group: ['three', 'three/*', 'ogl', 'ogl/*', '@rive-app/*', '@splinetool/*'], message: 'Rendering engines are imported only inside engines/ and scenes/.' },
];
const SCENES_STATIC = [
  { regex: '(^|/)(scenes|engines)/', message: 'Scenes and engines load only through the dynamic import() in scenes/registry.js, never statically (asset isolation).' },
];
/**
 * @param {...Array<Record<string, unknown>>} groups
 * @returns {import('eslint').Linter.RuleEntry}
 */
const restrict = (...groups) => ['error', { patterns: groups.flat() }];

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/', '.astro/', '.fixtures-tmp/', 'test-results/', 'playwright-report/', '.vercel/', '.lighthouseci/', 'tests/fixtures/cases/', 'motion/tokens.js', 'styles/fluid/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...astro.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      'no-restricted-syntax': ['error', { selector: "CallExpression[callee.property.name='attachShadow']", message: 'Light DOM only: no attachShadow() (spec: elements).' }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  // Framework-free layers: no Astro, no engines, no static scenes
  { files: ['lib/**', 'schema/**', 'elements/**', 'motion/**', 'tokens/**'], rules: { 'no-restricted-imports': restrict(ASTRO, ENGINES, SCENES_STATIC) } },
  { files: ['scripts/**'], rules: { 'no-restricted-imports': restrict(ENGINES, SCENES_STATIC), '@typescript-eslint/no-explicit-any': 'off' } },
  // Engines may use their vendor package; scenes may use engines. Neither may use Astro.
  { files: ['engines/**'], rules: { 'no-restricted-imports': restrict(ASTRO) } },
  { files: ['scenes/**'], rules: { 'no-restricted-imports': restrict(ASTRO) } },
  // Astro layer: may use Astro, never engines or scenes directly
  { files: ['src/**'], rules: { 'no-restricted-imports': restrict(ENGINES, SCENES_STATIC) } },
);
