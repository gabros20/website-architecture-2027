import react from "@astrojs/react";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: process.env.SITE_URL ?? "https://print-studio.example",
  trailingSlash: "never",
  build: { format: "file" },
  integrations: [react()],
  // English at /, Hungarian under /hu/. Each file in src/pages/hu/ renders the page of the same name above it.
  i18n: { locales: ["en", "hu"], defaultLocale: "en", routing: { prefixDefaultLocale: false } },
  // Astro writes the hash of every inline script it needs into each page. The header policy in package.json allows
  // inline scripts, and this stricter one wins, because a browser applies both.
  security: {
    csp: {
      styleDirective: { resources: ["'self'", { resource: "'unsafe-inline'", kind: "attribute" }] },
    },
  },
});
