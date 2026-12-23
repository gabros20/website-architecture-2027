import react from "@astrojs/react";
import { defineConfig } from "astro/config";
import pkg from "./package.json" with { type: "json" };
import { address } from "./scripts/address.ts";

// Other sites that may send scripts or styles are listed once, in package.json → config.hosting.csp.
const allowed: Record<string, string | undefined> = pkg.config.hosting.csp;
const sources = (name: string) => [
  "'self'",
  ...(allowed[name] ?? "").split(" ").filter((source) => source && source !== "'unsafe-inline'"),
];

// English is at /, every other language under its code. A file in src/pages/<code>/ renders the page of the same name.
const locales = ["en"];
locales.push("hu"); // hungarian

export default defineConfig({
  site: address(),
  trailingSlash: "never",
  build: { format: "file" },
  integrations: [react()],
  i18n: { locales, defaultLocale: "en", routing: { prefixDefaultLocale: false } },
  // Astro writes the hash of every inline script it needs into each page. The header policy in package.json allows
  // inline scripts, and this stricter one wins, because a browser applies both.
  security: {
    csp: {
      scriptDirective: { resources: sources("script-src") },
      styleDirective: { resources: [...sources("style-src"), { resource: "'unsafe-inline'", kind: "attribute" }] },
    },
  },
});
