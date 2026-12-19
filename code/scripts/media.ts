// pnpm media:push <file> [--id=<id>] [--alt-hu=…] [--alt-en=…]
// Uploads an original under an immutable, content-hashed key and adds a manifest entry.
// Driver: MEDIA_DRIVER=local (default; copies into tests/fixtures/media-store, no credentials)
//         MEDIA_DRIVER=r2 (uploads to R2 with the bucket from MEDIA_BUCKET; not implemented in the starter).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { basename, dirname, join, extname } from 'node:path';
import sharp from 'sharp';
import { keyFor, LOCAL_STORE } from '../lib/media.ts';

const [cmd, file, ...flags] = process.argv.slice(2);
const opt = (name: string) => flags.find((f) => f.startsWith(`--${name}=`))?.split('=').slice(1).join('=');

if (cmd !== 'push' || !file) {
  console.error('usage: pnpm media:push <file> [--id=<id>] [--alt-hu=...] [--alt-en=...]');
  process.exit(2);
}

const bytes = readFileSync(file);
const hash = createHash('sha256').update(bytes).digest('hex');
const key = keyFor(hash, basename(file));
const id = opt('id') ?? basename(file, extname(file)).toLowerCase().replace(/[^a-z0-9]+/g, '-');
const driver = process.env.MEDIA_DRIVER ?? 'local';

if (driver === 'local') {
  const dest = join(LOCAL_STORE, key);
  if (!existsSync(dest)) {
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(file, dest);
  }
} else {
  console.error(`media driver "${driver}" is not implemented in the starter; the interface is: put(key, bytes) without overwrite`);
  process.exit(2);
}

const { width, height } = await sharp(bytes).metadata();
const manifestPath = 'content/media.json';
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { items: [] };
const existing = manifest.items.find((m: { id: string }) => m.id === id);
const entry = {
  id,
  key,
  kind: 'image',
  width,
  height,
  focal: existing?.focal ?? [0.5, 0.5],
  alt: existing?.alt ?? { hu: opt('alt-hu') ?? '', en: opt('alt-en') ?? '' },
  ...(existing?.credit ? { credit: existing.credit } : {}),
};
if (existing) Object.assign(existing, entry);
else manifest.items.push(entry);
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`${id}  ${key}${existing ? '  (replaced: the old key stays in storage)' : ''}`);
