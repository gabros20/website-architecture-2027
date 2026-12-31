import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

export default defineConfig({
  server: { port: 4408, strictPort: true },
  build: { assetsInlineLimit: 0 },
  plugins: [
    tanstackStart(),
    // Nitro turns the build into a server for a host. Vercel sets its own preset, everything else runs on Bun.
    nitro({
      preset: process.env.NITRO_PRESET ?? (process.env.VERCEL ? "vercel" : "bun"),
      // The clock goes on with answers that a stopped server left behind.
      plugins: ["./src/server/clock.ts", "./src/server/boot.ts"],
      compressPublicAssets: { brotli: true, gzip: true },
      // Files never reach src/start.ts, where every page gets its headers. A host that serves them itself learns these too.
      routeRules: {
        "/**": {
          headers: {
            "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
            "X-Content-Type-Options": "nosniff",
          },
        },
      },
      // The development database stays out of the server. Only tests and the dev server load it.
      rolldownConfig: { external: ["@electric-sql/pglite", "@electric-sql/pglite-pgvector"] },
    }),
    react(),
  ],
});
