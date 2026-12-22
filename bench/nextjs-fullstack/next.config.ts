import type { NextConfig } from "next";

/** Security headers on every answer. The content policy is in src/proxy.ts, because it needs a nonce per request. */
const headers = {
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};

export default {
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The repository around this folder has a lockfile too. Without this, Next.js takes that folder as the project.
  turbopack: { root: import.meta.dirname },
  // The in-memory database loads its own WebAssembly files, so it stays out of the bundle.
  serverExternalPackages: ["@electric-sql/pglite"],
  headers: async () => [
    { source: "/:path*", headers: Object.entries(headers).map(([key, value]) => ({ key, value })) },
  ],
} satisfies NextConfig;
