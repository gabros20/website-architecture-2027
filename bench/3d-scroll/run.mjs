import { chromium } from 'playwright';
import lighthouse from 'lighthouse';
import desktop from 'lighthouse/core/config/desktop-config.js';
import { execFileSync } from 'node:child_process';
import { mkdtempDisposableSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { cpus, arch, platform, release, totalmem, tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { serve } from './server.mjs';

process.chdir(import.meta.dirname);
const smoke = process.argv.includes('--smoke');
const count = smoke ? 1 : 5;
const folder = smoke ? '.cache' : 'results';
mkdirSync(folder, { recursive: true });
const save = (name, data) => writeFileSync(folder + '/' + name + '.json', JSON.stringify(data, null, 2) + '\n');
const viewport = { width: 1280, height: 800 };
const duration = 5000;
const args = ['--remote-debugging-port=0', ...(platform() === 'darwin' ? ['--use-angle=metal'] : [])];
const build = (cwd, env) => execFileSync('pnpm', ['build'], { cwd, env: { ...process.env, ...env }, stdio: 'inherit' });
build('../../code', { CHAIR_BENCH: '1' });
build('next', { NEXT_TELEMETRY_DISABLED: '1' });

const sites = {
  astro: await serve('../../code/dist', 'bench/chair/index.html'),
  next: await serve('next/out', 'index.html'),
};
const host = {
  started: new Date().toISOString(), cpu: cpus()[0].model, logicalCores: cpus().length, ram: totalmem(),
  platform: platform(), arch: arch(), kernel: release(), node: process.version, args, viewport, dpr: 1,
  osVersion: platform() === 'darwin' ? execFileSync('sw_vers', ['-productVersion'], { encoding: 'utf8' }).trim() : release(),
  runs: count, duration, compression: 'Brotli q11 for text and GLB, images and WOFF2 as-is',
  packages: JSON.parse(readFileSync('package.json')).devDependencies,
  nextPackages: JSON.parse(readFileSync('next/package.json')).dependencies,
  starterPackages: JSON.parse(readFileSync('../../code/package.json')).dependencies,
};
const lh = [], runs = [];
const order = (i) => i % 2 ? ['next', 'astro'] : ['astro', 'next'];

async function audit(port, stack, preset, round) {
  const { lhr } = await lighthouse(sites[stack].url, {
    port, hostname: '127.0.0.1', onlyCategories: ['performance'], logLevel: 'error', output: 'json',
  }, preset === 'desktop' ? desktop : undefined);
  assert(!lhr.runtimeError, lhr.runtimeError?.message);
  const a = lhr.audits;
  const metrics = {
    score: Math.round(lhr.categories.performance.score * 100),
    lcp: a['largest-contentful-paint'].numericValue, tbt: a['total-blocking-time'].numericValue,
    cls: a['cumulative-layout-shift'].numericValue, si: a['speed-index'].numericValue,
    fcp: a['first-contentful-paint'].numericValue,
  };
  assert(Object.values(metrics).every(Number.isFinite));
  const requests = a['network-requests'].details.items.map(r => new URL(r.url).pathname);
  assert(requests.includes('/iv/iv.glb') && requests.includes('/iv/walnut.jpg'), 'Lighthouse missed the model');
  const { formFactor, screenEmulation, throttling, throttlingMethod, emulatedUserAgent } = lhr.configSettings;
  host[preset] = { formFactor, screenEmulation, throttling, throttlingMethod, emulatedUserAgent };
  lh.push({ stack, round, preset, metrics, requests, warnings: lhr.runWarnings, fetchTime: lhr.fetchTime,
    benchmarkIndex: lhr.environment.benchmarkIndex, lighthouseVersion: lhr.lighthouseVersion });
  save('lighthouse', lh);
  console.log('LH', round, stack, preset, metrics);
}

const group = path => {
  if (path === '/') return 'html';
  if (path.endsWith('.webp')) return 'poster';
  if (path.endsWith('.jpg')) return 'textures';
  if (path.endsWith('.glb')) return 'model';
  if (path.endsWith('.woff2')) return 'fonts';
  return path.split('.').pop();
};

async function measure(browser, stack, rate, round) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await cdp.send('Performance.enable');
  await cdp.send('Network.enable');
  const network = new Map();
  cdp.on('Network.responseReceived', ({ requestId, response }) => {
    const path = new URL(response.url).pathname;
    if (path === '/favicon.ico') return;
    network.set(requestId, { path, kind: group(path), status: response.status });
  });
  cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
    const r = network.get(requestId);
    if (r) r.transfer = encodedDataLength;
  });
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  await page.goto(sites[stack].url);
  await page.waitForSelector('site-scene[data-state=ready]', { timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(450);
  const { first, renderer, width, height, range } = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const gl = canvas.getContext('webgl2');
    return {
      first: performance.getEntriesByName('chair:first-frame')[0].startTime,
      renderer: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      width: canvas.width, height: canvas.height, range: document.documentElement.scrollHeight - innerHeight,
    };
  });
  assert.deepEqual([width, height, range], [1280, 800, 1600]);
  host.renderer ??= renderer;
  assert.equal(renderer, host.renderer);
  const requests = [...network.values()];
  // CDP dataReceived can omit blob bodies. The same-origin Resource Timing
  // entries include the decoded size even when fetch ends in response.blob().
  const bodies = await page.evaluate(() => Object.fromEntries(
    [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')]
      .map(e => [new URL(e.name).pathname, e.decodedBodySize])));
  const totals = {};
  for (const r of requests) {
    r.decoded = bodies[r.path];
    assert(r.status === 200 && r.transfer > 0 && r.decoded > 0, JSON.stringify(r));
    const t = totals[r.kind] ??= { requests: 0, transfer: 0, decoded: 0 };
    t.requests++;
    t.transfer += r.transfer;
    t.decoded += r.decoded;
  }
  for (const key of ['js', 'html', 'css', 'fonts', 'model', 'textures', 'poster']) assert(totals[key], key);
  // Throttle only the scroll. Loading is a separate, native-speed measurement.
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const before = await metrics();
  const trace = await page.evaluate(async duration => {
    const tasks = [], frames = [], draws = [];
    const observer = new PerformanceObserver(list => {
      for (const e of list.getEntries()) tasks.push([e.startTime, e.duration]);
    });
    observer.observe({ type: 'longtask' });
    const proto = WebGL2RenderingContext.prototype;
    const original = proto.drawElements;
    proto.drawElements = function (...args) {
      original.apply(this, args);
      draws.push(performance.now());
    };
    const travel = document.documentElement.scrollHeight - innerHeight;
    await new Promise(resolve => {
      const step = t => {
        frames.push(t);
        const p = Math.min(1, (t - frames[0]) / duration);
        scrollTo(0, Math.round(p * travel));
        if (p < 1) requestAnimationFrame(step);
        else requestAnimationFrame(() => requestAnimationFrame(resolve));
      };
      requestAnimationFrame(step);
    });
    observer.disconnect();
    proto.drawElements = original;
    return { frames, draws, tasks, progress: document.querySelector('[data-pin-stage]').style.getPropertyValue('--p') };
  }, duration);
  const after = await metrics();
  assert.equal(Number(trace.progress), 1);
  assert(trace.draws.length > 30, 'Missing model frames');
  assert.deepEqual(errors, []);
  const intervals = trace.frames.slice(1).map((t, i) => t - trace.frames[i]).sort((a, b) => a - b);
  const q = p => intervals[Math.ceil(p * intervals.length) - 1];
  const stats = {
    p50: q(.50), p95: q(.95), p99: q(.99),
    dropped: intervals.reduce((n, d) => n + Math.max(0, Math.round(d * 60 / 1000) - 1), 0),
    longFrames: intervals.filter(d => d > 50).length, longTasks: trace.tasks.length,
    scriptMs: (after.ScriptDuration - before.ScriptDuration) * 1000,
    heapMiB: after.JSHeapUsedSize / 1048576, draws: trace.draws.length,
  };
  runs.push({ stack, rate, round, first, requests, totals, stats, before, after, trace });
  save('playwright', runs);
  console.log('scroll', round, stack, rate, first, stats);
  await context.close();
}

// A fresh profile per invocation, cold navigations within it. Alternate the order in each pair.
const profile = mkdtempDisposableSync(join(tmpdir(), 'chair-'));
try {
  const context = await chromium.launchPersistentContext(profile.path, { channel: 'chromium', args, headless: true });
  try {
    const browser = context.browser();
    host.browser = browser.version();
    const port = Number(readFileSync(join(profile.path, 'DevToolsActivePort'), 'utf8').split('\n')[0]);
    for (let round = 1; round <= count; round++) {
      for (const preset of ['mobile', 'desktop']) {
        for (const stack of order(round + Number(preset === 'mobile'))) await audit(port, stack, preset, round);
      }
      save('environment', host);
    }
    for (let round = 1; round <= count; round++) {
      for (const rate of [1, 4]) {
        for (const stack of order(round + Number(rate === 1))) await measure(browser, stack, rate, round);
      }
      save('environment', host);
    }
  } finally { await context.close(); }
} finally {
  profile.remove();
  for (const site of Object.values(sites)) site.close();
}
if (!smoke) await import('./report.mjs');
