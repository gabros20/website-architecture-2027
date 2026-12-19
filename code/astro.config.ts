// The only config file that may use Astro. Package versions and option shapes were checked against the
// Astro 7.5 docs (docs MCP) on 17 Dec 2026.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import type { Plugin } from 'vite';
import { defineConfig, fontProviders } from 'astro/config';
import mdx from '@astrojs/mdx';
import { satteri } from '@astrojs/markdown-satteri';
import site from './content/site.json' with { type: 'json' };
import { speculationHash } from './lib/speculation.ts';
import { viewTransitionHash } from './lib/view-transition.ts';
import { motionGateHash } from './lib/motion-gate.ts';

const MEDIA_ORIGIN = process.env.MEDIA_ORIGIN; // set for the R2 driver, e.g. https://media.example.com
// Preview builds carry /lab/shaders/, which upscales test textures into blob: URLs; production never allows blob:.
const LAB_BLOB = process.env.PUBLIC_PREVIEW === '1' ? ' blob:' : '';

/**
 * Records which client chunks are scene or engine code, from the bundle graph rather than file names.
 * scripts/budget.ts and the asset-isolation test read .astro/asset-classes.json.
 */
function assetClasses(): Plugin {
  return {
    name: 'site:asset-classes',
    apply: 'build',
    generateBundle(_options, bundle) {
      // bundle: OutputBundle (Rolldown); typed through Vite's Plugin
      if (this.environment?.name && this.environment.name !== 'client') return;
      const classes: Record<string, string> = {};
      for (const [file, out] of Object.entries(bundle)) {
        if (out.type !== 'chunk') continue;
        const ids = out.moduleIds.map((m) => m.replaceAll('\\', '/'));
        const scene = ids.map((m) => /\/scenes\/([a-z0-9-]+)\/index\.js$/.exec(m)?.[1]).find(Boolean);
        const engine = ids.map((m) => /\/engines\/([a-z0-9-]+)\//.exec(m)?.[1] ?? /\/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?(ogl|three|@rive-app|@splinetool)\//.exec(m)?.[1]).find(Boolean);
        if (scene) classes[file] = `scene:${scene}${engine ? `+engine:${engine}` : ''}`;
        else if (engine) classes[file] = `engine:${engine}`;
        else if (ids.some((m) => m.endsWith('/scenes/registry.js'))) classes[file] = 'scene-registry';
      }
      mkdirSync('.astro', { recursive: true });
      writeFileSync('.astro/asset-classes.json', JSON.stringify(classes, null, 2) + '\n');
    },
  };
}

/** Moves /<locale>/404/index.html to /<locale>/404.html, where static hosts look for the nearest 404 page. */
function localized404(): AstroIntegration {
  return {
    name: 'site:localized-404',
    hooks: {
      'astro:build:done': ({ dir }) => {
        for (const locale of site.locales) {
          const from = new URL(`${locale}/404/index.html`, dir);
          if (!existsSync(from)) continue;
          renameSync(from, new URL(`${locale}/404.html`, dir));
          rmSync(new URL(`${locale}/404/`, dir), { recursive: true });
        }
      },
    },
  };
}

/**
 * Moves Astro's CSP <meta> to directly after <meta charset>. Astro writes it after the other head content, and
 * a policy set in a <meta> covers only what follows it, so the inline font styles, the view-transition opt-in
 * and the speculation rules before it went unchecked. tests/e2e/csp.spec.ts checks the order.
 */
function cspFirst(): AstroIntegration {
  const META = /<meta http-equiv="content-security-policy" content="[^"]*">/;
  const CHARSET = '<meta charset="utf-8">';
  return {
    name: 'site:csp-first',
    hooks: {
      'astro:build:done': ({ dir }) => {
        const root = fileURLToPath(dir);
        for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
          if (!file.endsWith('.html')) continue;
          const path = `${root}/${file}`;
          const html = readFileSync(path, 'utf8');
          const meta = META.exec(html)?.[0];
          if (!meta) continue; // no policy on this page; the CSP test requires one on every route
          if (!html.includes(CHARSET)) throw new Error(`site:csp-first: ${file} has a CSP but no ${CHARSET}`);
          writeFileSync(path, html.replace(meta, '').replace(CHARSET, CHARSET + meta));
        }
      },
    },
  };
}

export default defineConfig({
  site: site.origin,
  output: 'static',
  trailingSlash: site.trailingSlash as 'always' | 'never',
  prefetch: false,                 // speculation rules are written into the layout instead
  compressHTML: true,              // HTML-aware whitespace; Astro 7's 'jsx' default strips spaces between inline elements
  fetchFile: null,                 // static site: no request pipeline; src/fetch.ts stays an ordinary name
  devToolbar: { enabled: false },
  // No `i18n` block: languages and URLs come from lib/routes.ts (one route map for pages, links, alternates,
  // sitemaps). Astro's i18n middleware with prefixDefaultLocale would also answer 404 for any page outside
  // /hu/ and /en/ (the dev-only /_specimen), and `routing: "manual"` requires a middleware file we don't need.
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        `img-src 'self' data:${LAB_BLOB}${MEDIA_ORIGIN ? ` ${MEDIA_ORIGIN}` : ''}`,
        "font-src 'self'",
        `connect-src 'self'${LAB_BLOB}${MEDIA_ORIGIN ? ` ${MEDIA_ORIGIN}` : ''}`,
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ],
      scriptDirective: { hashes: [motionGateHash, speculationHash] },
      styleDirective: { hashes: [viewTransitionHash] },
    },
  },
  fonts: [
    {
      name: 'Inter Variable',
      cssVariable: '--font-inter',
      provider: fontProviders.npm({ remote: false }),
      options: { package: '@fontsource-variable/inter' },
      weights: ['100 900'],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
      fallbacks: ['system-ui', 'sans-serif'],
    },
    {
      name: 'Fraunces Variable',
      cssVariable: '--font-fraunces',
      provider: fontProviders.npm({ remote: false }),
      options: { package: '@fontsource-variable/fraunces' },
      weights: ['100 900'],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
      fallbacks: ['Georgia', 'serif'],
    },
  ],
  image: MEDIA_ORIGIN ? { remotePatterns: [{ protocol: 'https', hostname: new URL(MEDIA_ORIGIN).hostname }] } : {},
  markdown: {
    processor: satteri({
      // quotes and dashes are typed in the source per language (Hungarian „…” and –); see the content lint
      features: { smartPunctuation: { quotes: false, dashes: false, ellipses: true } },
    }),
    syntaxHighlight: false,        // Shiki's inline styles conflict with the CSP; use Prism if code blocks are ever needed
  },
  integrations: [mdx(), localized404(), cspFirst()],
  vite: {
    plugins: [assetClasses()],
    build: {
      // Lightning CSS (Vite 8) drops prefixes these browsers don't need; keep in step with the spec's Appendix A
      cssTarget: ['chrome126', 'edge126', 'firefox128', 'safari18', 'ios18'],
    },
  },
});
