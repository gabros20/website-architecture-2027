import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../../scripts/serve.ts';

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

test('only a hashed file that is there is cached for a year', async () => {
  const dist = mkdtempSync(join(tmpdir(), 'dist-'));
  mkdirSync(join(dist, '_astro'));
  writeFileSync(join(dist, '_astro/here.js'), '');
  writeFileSync(join(dist, '404.html'), '<!doctype html>');
  const { server, url } = await serve(dist);
  try {
    const cached = async (path: string) => (await fetch(url + path)).headers.get('cache-control') ?? '';
    assert.match(await cached('/_astro/here.js'), /max-age=31536000, immutable/);
    assert.doesNotMatch(await cached('/_astro/gone.js'), /31536000/);
  } finally {
    server.close();
    rmSync(dist, { recursive: true });
  }
});
