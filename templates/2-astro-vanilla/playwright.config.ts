// Browser tests run against the built output (dist/) served like the host serves it; they never build.
// Projects: site (behaviour on dist/), boundary (the kit without Astro), shots (visual baselines, reviewed by a person),
// and firefox-*/webkit-* (cross-engine checks, pnpm test:engines; needs `playwright install firefox webkit`).
import { existsSync } from 'node:fs';
import { availableParallelism, loadavg } from 'node:os';
import { chromium, defineConfig, devices } from '@playwright/test';

// Ports can be moved (the fixture suite runs copies of the project side by side with a dev server).
const SITE_PORT = Number(process.env.SITE_PORT ?? 4399);
const KIT_PORT = Number(process.env.KIT_PORT ?? 4398);
const SITE = `http://127.0.0.1:${SITE_PORT}`;
const KIT = `http://127.0.0.1:${KIT_PORT}`;
const reuse = !process.env.CI && !process.env.FIXTURE;

// Cross-engine checks: the specs named here, on the built site and on the kit, in Firefox and WebKit.
// The Chromium-only SwiftShader flags are dropped for these engines.
const ENGINE_SPECS = /(focus)\.spec\.ts$/;
const engines = ([['firefox', 'Desktop Firefox'], ['webkit', 'Desktop Safari']] as const).flatMap(([name, device]) => [
  { name: `${name}-site`, testDir: 'tests/e2e', testMatch: ENGINE_SPECS, use: { ...devices[device], channel: undefined, launchOptions: {}, baseURL: SITE } },
  { name: `${name}-kit`, testDir: 'tests/boundary', testMatch: ENGINE_SPECS, use: { ...devices[device], channel: undefined, launchOptions: {}, baseURL: KIT } },
]);

// Animation tests time out when other programs already use every core. Then two at a time.
const busy = (loadavg()[0] ?? 0) > availableParallelism() * 1.5;

// Playwright's own Chromium is a large download. Without it, the tests use the Google Chrome on this computer.
const own = !!process.env.CI || existsSync(chromium.executablePath());

export default defineConfig({
  ...(busy && { workers: 2 }),
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    channel: own ? undefined : 'chrome',
    // WebGL in headless Chromium runs on SwiftShader
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] },
  },
  webServer: [
    { command: `node scripts/serve.ts dist ${SITE_PORT}`, url: `${SITE}/hu/`, reuseExistingServer: reuse },
    { command: `node scripts/serve.ts . ${KIT_PORT}`, url: `${KIT}/tests/boundary/standalone.html`, reuseExistingServer: reuse },
  ],
  projects: [
    { name: 'site', testDir: 'tests/e2e', use: { baseURL: SITE } },
    { name: 'boundary', testDir: 'tests/boundary', use: { baseURL: KIT } },
    {
      name: 'shots',
      testDir: 'tests/shots',
      // SwiftShader cannot capture the full 10,296px home in one surface. These
      // static poster baselines need no GPU. Behaviour tests still run WebGL.
      use: { baseURL: SITE, reducedMotion: 'reduce', launchOptions: { args: ['--disable-gpu'] } },
      expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' } },
    },
    ...engines,
  ],
});
