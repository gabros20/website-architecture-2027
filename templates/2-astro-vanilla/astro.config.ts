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

// Unicode ranges of Fontsource's latin and latin-ext subsets (@fontsource-variable/* 5.3), and the Hungarian letters
// outside latin that the small per-family file carries.
const LATIN: [string, ...string[]] = ['U+0000-00FF', 'U+0131', 'U+0152-0153', 'U+02BB-02BC', 'U+02C6', 'U+02DA', 'U+02DC', 'U+0304', 'U+0308', 'U+0329', 'U+2000-206F', 'U+20AC', 'U+2122', 'U+2191', 'U+2193', 'U+2212', 'U+2215', 'U+FEFF', 'U+FFFD'];
const LATIN_EXT: [string, ...string[]] = ['U+0100-02BA', 'U+02BD-02C5', 'U+02C7-02CC', 'U+02CE-02D7', 'U+02DD-02FF', 'U+0304', 'U+0308', 'U+0329', 'U+1D00-1DBF', 'U+1E00-1E9F', 'U+1EF2-1EFF', 'U+2020', 'U+20A0-20AB', 'U+20AD-20C4', 'U+2113', 'U+2C60-2C7F', 'U+A720-A7FF'];
const HUNGARIAN: [string, ...string[]] = ['U+0150-0151', 'U+0170-0171'];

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
  // Fontsource's latin and latin-ext files, plus a 2 KB file per family with the only latin-ext letters this
  // site's Hungarian uses (ő ű Ő Ű), cut from latin-ext by `pnpm fonts:hu` (scripts/fonts-hu.ts). Faces whose
  // ranges overlap resolve to the one declared last, so Hungarian pages fetch the small file and never the 34–86 KB
  // latin-ext one; any other latin-ext letter still gets the full file.
  fonts: (['Inter', 'Fraunces'] as const).map((family) => {
    const id = family.toLowerCase();
    const pkg = `@fontsource-variable/${id}/files/${id}`;
    type Range = [string, ...string[]];
    type Face = { weight: string; style: 'normal'; src: [string]; unicodeRange: Range };
    const face = (src: string, unicodeRange: Range): Face => ({ weight: '100 900', style: 'normal', src: [src], unicodeRange });
    return {
      name: `${family} Variable`,
      cssVariable: `--font-${id}` as const,
      provider: fontProviders.local(),
      options: {
        // latin first: Astro measures the fallback font's size-adjust from the first face's file.
        variants: [
          face(`${pkg}-latin-wght-normal.woff2`, LATIN),
          face(`${pkg}-latin-ext-wght-normal.woff2`, LATIN_EXT),
          face(`./src/assets/fonts/${id}-hu-wght-normal.woff2`, HUNGARIAN),
        ] as [Face, ...Face[]],
      },
      fallbacks: family === 'Inter' ? ['system-ui', 'sans-serif'] : ['Georgia', 'serif'],
    };
  }),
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
      rolldownOptions: {
        output: {
          // OGL and the adapter every scene uses (engines/ogl/index.js, activation.js) in one chunk. Left to itself
          // the bundler splits off any module one scene doesn't use (Texture, once stepping-stones needed none),
          // and every other scene then pays another request and about 0.3 KB of compression overhead. Only scenes
          // and engines import OGL (lint rule); image-pass and static-mesh stay with the scenes that use them.
          codeSplitting: {
            groups: [{ name: 'ogl', test: /node_modules[\\/]ogl[\\/]|engines[\\/]ogl[\\/](index|activation)\.js$/ }],
          },
        },
      },
    },
  },
});
