import type { NextConfig } from "next";

/** Security headers on every answer. The content policy is in src/proxy.ts, because it needs a new value per request. */
const headers = {
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};
const list = (values: Record<string, string>) => Object.entries(values).map(([key, value]) => ({ key, value }));

export default {
  // Your own server gets a folder with everything it needs. Vercel packs the app in its own way.
  ...(process.env.VERCEL ? {} : { output: "standalone" as const }),
  // The photos are ready to use. The image service would only be one more thing that anybody can call.
  images: { unoptimized: true },
  poweredByHeader: false,
  // A page waits for its title. Otherwise Next.js sends the title after the rest, and when a page refreshes the title
  // can be gone for a third of a second. Take this out when a title needs a slow query.
  htmlLimitedBots: /.*/,
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Nothing here sends more than a short form. Raise it where you accept files, or send those straight to storage.
    serverActions: { bodySizeLimit: "100kb" },
    proxyClientMaxBodySize: "200kb",
  },
  // A folder above this one may have a lockfile too. Without this, Next.js takes that folder as the project.
  turbopack: {
    root: import.meta.dirname,
    rules: { "*.ts": { condition: { query: "?raw" }, type: "text" } }, // import text from "./file.ts?raw"
  },
  // The in-memory database loads its own WebAssembly files, so it stays out of the bundle. It's for development, tests
  // and bun run preview, which find it in this project's node_modules. A real server gets neither it nor an image tool.
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingExcludes: {
    "/**": ["node_modules/@electric-sql/**", "node_modules/sharp/**", "node_modules/@img/**"],
  },
  headers: () => [
    { source: "/:path*", headers: list(headers) },
    // An answer with data can be about one person. Pages say this by themselves.
    { source: "/api/:path*", headers: list({ "Cache-Control": "private, no-store" }) },
  ],
} satisfies NextConfig;
