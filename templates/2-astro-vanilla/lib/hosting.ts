// The hosting policy: one source for every host. scripts/hosting.ts writes each host's config from it
// (public/_headers and public/_redirects for Cloudflare and Netlify, netlify.toml, vercel.json, wrangler.jsonc,
// deploy/nginx.conf, deploy/Caddyfile), scripts/serve.ts serves dist/ by it, and scripts/smoke.ts checks a
// deployed origin against it. Languages and the default language come from content/site.json.
// The Content Security Policy is not here: Astro writes it per page as a <meta> tag (security.csp).

export type HostingSite = { locales: string[]; defaultLocale: string };

export type HostingPolicy = {
  /** Exact-path redirects. The root goes to the default language with a real redirect, not a meta refresh. */
  redirects: Array<{ from: string; to: string; status: 301 | 302 | 308 }>;
  /** Headers by path pattern: `/*` (everything), `/dir/*` (a prefix) or `/*.ext` (an extension). `found`: only
   *  with a file that is there, never with a 404. */
  headers: Array<{ path: string; values: Record<string, string>; found?: true }>;
  /** Cache-Control for everything else (HTML, feeds, unhashed files). Managed hosts already default to this;
   *  the generated VPS configs set it explicitly. */
  revalidate: string;
  /** The page served with HTTP 404 under each prefix, longest prefix first. */
  notFound: Array<{ prefix: string; page: string }>;
  /** Content types the managed hosts don't know. */
  types: Record<string, string>;
  /** Compressed on the fly by servers that don't do it themselves (nginx, Caddy, scripts/serve.ts). */
  compress: string[];
};

export const SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  // frame-ancestors is ignored in a <meta> policy, so it travels as a header. It adds a restriction and
  // relaxes nothing in the per-page policy.
  'Content-Security-Policy': "frame-ancestors 'none'",
};

export const IMMUTABLE = 'public, max-age=31536000, immutable';
/** For Cloudflare and Netlify, whose header file can't tell a 404 from a file. A tab that is older than the last
 *  deployment asks for files that are gone, and would remember that for a year. A file that is there comes from the
 *  browser's cache all the same, and is asked for again in the background. */
export const A_DAY = 'public, max-age=86400, stale-while-revalidate=31536000';

export function hostingPolicy(site: HostingSite): HostingPolicy {
  const locales = [...site.locales].sort((a, b) => b.length - a.length);
  return {
    redirects: [{ from: '/', to: `/${site.defaultLocale}/`, status: 302 }],
    headers: [
      { path: '/*', values: SECURITY_HEADERS },
      // Hashed by the build: a changed file gets a new name, so it can be cached for a year.
      { path: '/_astro/*', values: { 'Cache-Control': IMMUTABLE }, found: true },
      { path: '/*.md', values: { 'Content-Type': 'text/markdown; charset=utf-8' }, found: true },
    ],
    revalidate: 'public, max-age=0, must-revalidate',
    notFound: [...locales.map((l) => ({ prefix: `/${l}/`, page: `/${l}/404.html` })), { prefix: '/', page: '/404.html' }],
    types: { '.md': 'text/markdown; charset=utf-8', '.glb': 'model/gltf-binary' },
    compress: ['text/html', 'text/css', 'text/javascript', 'text/markdown', 'text/plain', 'application/json',
      'application/xml', 'image/svg+xml', 'model/gltf-binary'],
  };
}

/** Does a header path pattern match a request path? */
export function matchesPath(pattern: string, path: string): boolean {
  if (pattern === '/*') return true;
  if (pattern.startsWith('/*.')) return path.endsWith(pattern.slice(2));
  if (pattern.endsWith('/*')) return path.startsWith(pattern.slice(0, -1));
  return pattern === path;
}

/** The headers a host sends for a path under this policy (later rules override earlier ones). */
export function headersFor(policy: HostingPolicy, path: string, found = true): Record<string, string> {
  const out: Record<string, string> = { 'Cache-Control': policy.revalidate };
  for (const rule of policy.headers) if (matchesPath(rule.path, path) && (found || !rule.found)) Object.assign(out, rule.values);
  return out;
}

/** The 404 page for a path: the longest matching language prefix, else the root one. */
export function notFoundPage(policy: HostingPolicy, path: string): string {
  return (policy.notFound.find((n) => path.startsWith(n.prefix)) ?? policy.notFound.at(-1)!).page;
}
