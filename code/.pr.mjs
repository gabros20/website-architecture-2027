import { chromium } from '@playwright/test';
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--disable-background-networking', '--disable-field-trial-config'] });
const ctx = await browser.newContext({ viewport: null }); const page = await ctx.newPage();
const cdp = await page.context().newCDPSession(page);
await cdp.send('Preload.enable');
for (const ev of ['Preload.ruleSetUpdated', 'Preload.preloadEnabledStateUpdated', 'Preload.prerenderStatusUpdated', 'Preload.prefetchStatusUpdated', 'Preload.preloadingAttemptSourcesUpdated'])
  cdp.on(ev, (e) => console.log(ev.replace('Preload.', ''), JSON.stringify(e).replace(/"ruleSet":\{[^}]*\}/, '').slice(0, 300)));
await page.goto('http://127.0.0.1:4322/hu/');
await page.waitForTimeout(800);
const link = page.locator('header a[href="/hu/munkak/"]').first();
await link.hover(); await page.waitForTimeout(2000);
await browser.close();
