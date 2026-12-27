// Serves a folder the way the static hosts do, by the hosting policy (lib/hosting.ts): _redirects, directory
// index.html with the slash redirect, the nearest 404.html with a real HTTP 404, the policy's headers, and
// brotli or gzip like a CDN, so local Lighthouse runs measure what visitors download. No rewrites.
// Used by pnpm preview, test:site, Lighthouse and the boundary test.
// usage: node scripts/serve.ts <dir> [port]
import { createServer, type Server, type ServerResponse } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize, resolve } from 'node:path';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
import { hostingPolicy, headersFor } from '../lib/hosting.ts';

const site = JSON.parse(readFileSync(join(import.meta.dirname, '../content/site.json'), 'utf8'));
const policy = hostingPolicy(site);
const compressed = new Map<string, Buffer>();

function body(file: string, type: string, accept: string): { data: Buffer; encoding?: string } {
  const data = readFileSync(file);
  if (data.length < 512 || !policy.compress.some((t) => type.startsWith(t))) return { data };
  const encoding = /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : undefined;
  if (!encoding) return { data };
  const key = `${encoding}:${file}:${statSync(file).mtimeMs}`;
  let packed = compressed.get(key);
  if (!packed) {
    packed = encoding === 'br'
      ? brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } })
      : gzipSync(data, { level: 9 });
    compressed.set(key, packed);
  }
  return { data: packed, encoding };
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.avif': 'image/avif', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.glb': 'model/gltf-binary',
};

function send(res: ServerResponse, status: number, file: string, path: string, accept: string) {
  const type = TYPES[extname(file)] ?? 'application/octet-stream';
  const { data, encoding } = body(file, type, accept);
  res.writeHead(status, {
    'Content-Type': type,
    ...headersFor(policy, path, status === 200),
    ...(encoding && { 'Content-Encoding': encoding, Vary: 'Accept-Encoding' }),
  });
  res.end(data);
}

function redirects(root: string): Array<[string, string, number]> {
  const file = join(root, '_redirects');
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split(/\s+/)).map(([from, to, code]) => [from, to, Number(code ?? 302)]);
}

export function serve(dir: string, port = 0): Promise<{ server: Server; url: string }> {
  const root = resolve(dir);
  const rules = redirects(root);
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = decodeURIComponent(url.pathname);
    const rule = rules.find(([from]) => from === path);
    if (rule) {
      res.writeHead(rule[2], { Location: rule[1] });
      return res.end();
    }
    const safe = normalize(path).replace(/^(\.\.[/\\])+/, '');
    let file = join(root, safe);
    if (existsSync(file) && statSync(file).isDirectory()) {
      if (!path.endsWith('/')) {
        res.writeHead(308, { Location: `${path}/${url.search}` });
        return res.end();
      }
      file = join(file, 'index.html');
    }
    const accept = String(req.headers['accept-encoding'] ?? '');
    if (existsSync(file) && statSync(file).isFile()) return send(res, 200, file, path, accept);
    // nearest 404.html, walking up from the requested path
    const parts = safe.split('/').filter(Boolean);
    for (let i = parts.length; i >= 0; i--) {
      const candidate = join(root, ...parts.slice(0, i), '404.html');
      if (existsSync(candidate)) return send(res, 404, candidate, path, accept);
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => {
    const addr = server.address();
    ok({ server, url: `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : port}` });
  }));
}

if (import.meta.main) {
  const [dir = 'dist', port = '4321'] = process.argv.slice(2);
  const { url } = await serve(dir, Number(port));
  console.log(`serving ${dir} at ${url}`);
}
