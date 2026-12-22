// bun run preview: serves the built site the way a host does. It applies public/_headers (so the security policy is
// live in the browser tests), compression, clean addresses, and the 404 or single-page fallback.
import { join } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";

const root = join(import.meta.dirname, "..");
const { config } = (await Bun.file(join(root, "package.json")).json()) as {
  config: { port: number; mock?: string; hosting: { dist: string; fallback: "spa" | "404" } };
};
const dist = join(root, config.hosting.dist);
const port = Number(process.env.PORT ?? config.port);

// config.mock: a (Request) => Response that stands in for the real API under /api/, here and in the dev server only.
type Handler = (request: Request) => Promise<Response>;
const mock = config.mock ? ((await import(join(root, config.mock))) as { default: Handler }).default : undefined;

const rules: { path: string; headers: [string, string][] }[] = [];
for (const line of (await Bun.file(join(dist, "_headers")).text()).split("\n")) {
  if (line.startsWith("/")) rules.push({ path: line.trim(), headers: [] });
  else if (line.startsWith("  ")) rules.at(-1)!.headers.push(line.trim().split(/: (.*)/s, 2) as [string, string]);
}
const matches = (rule: string, path: string) =>
  rule.endsWith("*") ? path.startsWith(rule.slice(0, -1)) : path === rule;

/** Compressed like on a host, so a page that measures its own weight says the truth here too. */
const packed = new Map<string, Uint8Array<ArrayBuffer>>();
async function send(file: Bun.BunFile, headers: Headers, request: Request, status = 200): Promise<Response> {
  if (!/text|javascript|json|svg/.test(file.type) || !request.headers.get("accept-encoding")?.includes("br"))
    return new Response(file, { status, headers });
  const key = `${file.name} ${file.lastModified}`;
  if (!packed.has(key))
    packed.set(
      key,
      new Uint8Array(brotliCompressSync(await file.bytes(), { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } })),
    );
  headers.set("content-type", file.type);
  headers.set("content-encoding", "br");
  headers.set("vary", "accept-encoding");
  return new Response(packed.get(key), { status, headers });
}

Bun.serve({
  port,
  async fetch(request) {
    const path = decodeURIComponent(new URL(request.url).pathname);
    if (mock && path.startsWith("/api/")) return mock(request);
    const headers = new Headers({ "cache-control": "public, max-age=0, must-revalidate" });
    // HTTPS-only headers would break http://localhost in WebKit.
    for (const r of rules)
      if (matches(r.path, path))
        for (const [k, v] of r.headers) if (k !== "Strict-Transport-Security") headers.set(k, v);
    const clean = path.replace(/\/$/, "");
    if (!clean.includes("..") && clean !== "/_headers")
      for (const name of [clean, `${clean}.html`, `${clean}/index.html`]) {
        const file = Bun.file(join(dist, name));
        if (name && (await file.exists())) return send(file, headers, request);
      }
    if (config.hosting.fallback === "spa" && !/\.\w+$/.test(path))
      return send(Bun.file(join(dist, "index.html")), headers, request);
    const missing = Bun.file(join(dist, "404.html"));
    return new Response((await missing.exists()) ? missing : "Not found", { status: 404, headers });
  },
});
console.log(`http://localhost:${port}`);
