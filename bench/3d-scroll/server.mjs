import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { once } from 'node:events';
import { extname, join } from 'node:path';
import { brotliCompressSync } from 'node:zlib';

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.txt': 'text/plain', '.svg': 'image/svg+xml',
};

// Compress before starting the browser. Serve both roots with identical headers and no disk IO.
export async function serve(root, entry) {
  const files = new Map();
  for (const name of readdirSync(root, { recursive: true })) {
    const ext = extname(name);
    if (!types[ext] || ![entry, '_astro/', '_next/', 'iv/', 'inter.woff2'].some(s => name.startsWith(s))) continue;
    const source = readFileSync(join(root, name));
    const br = ['.js', '.css', '.glb', '.html', '.txt', '.svg'].includes(ext);
    const data = br ? brotliCompressSync(source) : source;
    files.set('/' + name, { data, headers: {
      'Content-Length': data.length, 'Content-Type': types[ext], 'Cache-Control': 'public, max-age=3600',
      ...(br && { 'Content-Encoding': 'br' }),
    } });
  }
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const file = files.get(path === '/' ? '/' + entry : path);
    if (!file) return res.writeHead(path === '/favicon.ico' ? 204 : 404).end();
    res.writeHead(200, file.headers).end(file.data);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { url: 'http://127.0.0.1:' + server.address().port + '/', close: () => server.close() };
}
