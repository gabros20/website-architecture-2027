import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Vercel validates vercel.json against https://openapi.vercel.sh/vercel.json (additionalProperties: false) and fails
// the deployment on an unknown key. A `$comment` once passed every local check and broke the production build.
// The generator uses only these keys; add one here only after checking it in that schema.
const ALLOWED = new Set(['$schema', 'framework', 'buildCommand', 'installCommand', 'outputDirectory']);

test('vercel.json uses only keys Vercel accepts', () => {
  const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')) as Record<string, unknown>;
  const unknown = Object.keys(config).filter((key) => !ALLOWED.has(key));
  assert.deepEqual(unknown, [], `vercel.json has keys Vercel's schema may reject: ${unknown.join(', ')}`);
});

test('vercel.json builds the Build Output API, so the per-language 404 routes apply', () => {
  const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')) as Record<string, unknown>;
  assert.equal(config.framework, null);
  assert.match(String(config.buildCommand), /hosting\.ts --vercel-output/);
});
