// Arrival motion (motion/gate.js, styles/motion.css, elements/site-reveal): one thing animates a page's arrival.
// Every test samples every frame and fails if an entrance or reveal is ever visible and then hidden again,
// or if an entrance moves while a view transition is running.
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { sample } from './helpers.ts';

const home = sample('home').path;
const work = sample('content').path; // the work index, linked from the header; its first section is the page head
const caseStudy = sample('case-study').path;

type Frame = { t: number; vt: boolean; arrived: boolean; word: number | null };
/** The words' first keyframe (styles/motion.css, site-enter-word): 0.01, invisible but painted, until the page has arrived. */
const HELD = 0.01;
type Probe = { frames: Frame[]; flips: string[]; movedDuringTransition: number };

/** Records, from the first frame of every document: the first word's opacity, whether a transition runs, flips. */
async function watch(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __probe: Probe };
    w.__probe = { frames: [], flips: [], movedDuringTransition: 0 };
    const held = 0.01; // HELD, inlined: init scripts run in the page
    const seen = new Map<Element, boolean>();
    let n = 0;
    const tick = () => {
      const root = document.documentElement;
      const vt = root.matches(':active-view-transition');
      const word = document.querySelector('[data-enter="words"] > .word');
      const op = word ? +getComputedStyle(word).opacity : null;
      w.__probe.frames.push({ t: Math.round(performance.now()), vt, arrived: root.hasAttribute('data-arrived'), word: op });
      if (vt && op !== null && op > held + 0.01 && !root.hasAttribute('data-arrival-static')) w.__probe.movedDuringTransition++;
      // A flip: something that was seen (visible and on screen) becomes hidden again.
      for (const el of document.querySelectorAll('[data-enter], [data-enter="words"] > .word, site-reveal')) {
        const opaque = +getComputedStyle(el).opacity > 0.5;
        const box = el.getBoundingClientRect();
        if (seen.get(el) && !opaque) w.__probe.flips.push(`${el.tagName.toLowerCase()}${el.className ? '.' + el.className : ''} hidden again`);
        if (opaque && box.bottom > 0 && box.top < innerHeight) seen.set(el, true);
      }
      if (++n < 180) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
const probe = (page: Page) => page.evaluate(() => (window as unknown as { __probe: Probe }).__probe);
const settle = (page: Page) => page.waitForFunction(() => (window as unknown as { __probe: Probe }).__probe.frames.length >= 120);
const root = (page: Page) => page.locator('html');

/**
 * Serves every page with another arrival mode, as if content/site.json said so. The speculation rules go too:
 * a prefetched page bypasses page.route.
 */
async function arrivalMode(page: Page, mode: 'crossfade' | 'leave-enter') {
  await page.route(/\/$/, async (route) => {
    const response = await route.fetch();
    const html = (await response.text())
      .replace(/data-arrival-mode="[a-z-]+"/, `data-arrival-mode="${mode}"`)
      .replace(/<script type="speculationrules">.*?<\/script>/s, '');
    await route.fulfill({ response, body: html });
  });
}

test('fresh load: classified as load, the entrances run from the first frames and end visible', async ({ page }) => {
  await watch(page);
  await page.goto(home);
  await settle(page);
  await expect(root(page)).toHaveAttribute('data-arrival', 'load');
  await expect(root(page)).toHaveAttribute('data-arrived', '');
  const p = await probe(page);
  expect(p.flips).toEqual([]);
  expect(p.frames[0].word, 'first word held at its first keyframe').toBeCloseTo(HELD, 2);
  await expect(page.locator('[data-enter="words"] > .word').last()).toHaveCSS('opacity', '1');
});

for (const [from, to] of [[home, work], [work, caseStudy]] as const) {
  test(`link ${from} → ${to} (leave-enter): the old page fades out, then the entrances run`, async ({ page }) => {
    await page.goto(from);
    await watch(page);
    await page.locator(`a[href="${to}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`${to}$`));
    await settle(page);
    await expect(root(page)).toHaveAttribute('data-arrival', 'site');
    const p = await probe(page);
    expect(p.frames.some((f) => f.vt), 'a view transition ran').toBe(true);
    expect(p.movedDuringTransition, 'frames where the heading moved during the transition').toBe(0);
    expect(p.frames.find((f) => f.vt && f.arrived), 'arrived only after the transition').toBeUndefined();
    expect(p.flips).toEqual([]);
    await expect(page.locator('[data-enter="words"] > .word').last()).toHaveCSS('opacity', '1');
  });
}

test('crossfade mode: a link on this site shows the new page at rest; a fresh load still animates', async ({ page }) => {
  await arrivalMode(page, 'crossfade');
  await page.goto(home);
  const word = page.locator('[data-enter="words"] > .word').first();
  await expect(word).toHaveCSS('animation-name', 'site-enter-word');
  await watch(page);
  await page.locator(`header a[href="${work}"]`).first().click();
  await expect(page).toHaveURL(new RegExp(`${work}$`));
  await settle(page);
  await expect(root(page)).toHaveAttribute('data-arrival-static', '');
  await expect(word).toHaveCSS('animation-name', 'none');
  const p = await probe(page);
  expect(p.frames.some((f) => f.vt), 'the cross-fade ran').toBe(true);
  expect(p.frames.every((f) => f.word === 1), 'heading at rest in every frame').toBe(true);
  expect(p.flips).toEqual([]);
});

test('back and forward arrive at rest', async ({ page }) => {
  await page.goto(home);
  await page.locator(`header a[href="${work}"]`).first().click();
  await expect(page).toHaveURL(new RegExp(`${work}$`));
  await watch(page);
  await page.goBack();
  await settle(page);
  await expect(root(page)).toHaveAttribute('data-arrival', 'history');
  await expect(root(page)).toHaveAttribute('data-arrival-static', '');
  const p = await probe(page);
  expect(p.frames.every((f) => f.word === 1), 'heading at rest in every frame').toBe(true);
  await page.goForward();
  await settle(page);
  await expect(page).toHaveURL(new RegExp(`${work}$`));
  await expect(root(page)).toHaveAttribute('data-arrival-static', '');
  expect((await probe(page)).frames.every((f) => f.word === 1)).toBe(true);
});

test('reduced motion: nothing is hidden, nothing waits, no transition', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await watch(page);
  await page.goto(home);
  await settle(page);
  await expect(root(page)).not.toHaveAttribute('data-motion');
  await expect(root(page)).toHaveAttribute('data-arrived', '');
  expect((await probe(page)).frames.every((f) => f.word === 1)).toBe(true);
  await context.close();
});

test('without JavaScript every entrance and reveal is visible', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const path of [home, work, caseStudy]) {
    await page.goto(path);
    for (const el of await page.locator('[data-enter], [data-enter="words"] > .word, site-reveal').all()) await expect(el).toHaveCSS('opacity', '1');
  }
  await context.close();
});

test('if the module scripts fail, the entrances still run and nothing stays hidden', async ({ page }) => {
  await page.route(/\/_astro\/.*\.js$/, (route) => route.abort());
  await page.goto(home);
  await expect(page.locator('[data-enter="words"] > .word').last()).toHaveCSS('opacity', '1');
  for (const el of await page.locator('site-reveal').all()) await expect(el).not.toHaveAttribute('data-pending');
});

test('scroll reveals: hidden only below the viewport, revealed on scroll, never hidden again', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 640 } });
  const page = await context.newPage();
  await watch(page);
  await page.goto(home);
  await settle(page);
  const reveals = page.locator('site-reveal');
  expect(await reveals.count()).toBeGreaterThan(0);
  for (const el of await reveals.all()) {
    const below = await el.evaluate((e) => e.getBoundingClientRect().top >= innerHeight);
    if (below) await expect(el).toHaveAttribute('data-pending', '');
    else await expect(el).toHaveAttribute('data-revealed', '');
  }
  await reveals.last().scrollIntoViewIfNeeded();
  await expect(reveals.last()).toHaveAttribute('data-revealed', '');
  await expect(reveals.last()).toHaveCSS('opacity', '1');
  expect((await probe(page)).flips).toEqual([]);
  await context.close();
});

test('the gate runs first: before every stylesheet and every other script', async ({ request }) => {
  const html = await (await request.get(home)).text();
  const head = html.slice(0, html.indexOf('</head>'));
  const gate = head.indexOf('<script>(() => {');
  expect(gate).toBeGreaterThan(head.indexOf('http-equiv="content-security-policy"'));
  for (const tag of ['<style', '<link rel="stylesheet"', '<script type=', '<script src']) {
    const at = head.indexOf(tag);
    if (at > -1) expect(gate, `gate before ${tag}`).toBeLessThan(at);
  }
});

for (const width of [390, 1280]) {
  test(`split headings at ${width}px break lines the same with and without motion`, async ({ browser }) => {
    const height = async (reducedMotion: 'reduce' | 'no-preference') => {
      const context = await browser.newContext({ reducedMotion, viewport: { width, height: 800 } });
      const page = await context.newPage();
      await page.goto(caseStudy);
      await expect(root(page)).toHaveAttribute('data-arrived', '');
      await page.evaluate(() => document.fonts.ready);
      const h = await page.locator('h1.split').evaluate((el) => Math.round(el.getBoundingClientRect().height));
      await context.close();
      return h;
    };
    expect(await height('no-preference')).toBe(await height('reduce'));
  });
}

// `transition-duration: 0.01ms` on everything switches transitions on where there were none, for every property.
// On a busy computer a heading then stayed at the browser's own size.
test('with reduced motion nothing has a transition, so a style applies at once', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(caseStudy);
  const sizes = await page.locator('h1.split').evaluate((el: HTMLElement) => {
    const before = getComputedStyle(el).fontSize;
    el.style.fontSize = '20px';
    return [before === '20px', getComputedStyle(el).fontSize, el.getAnimations().length];
  });
  expect(sizes).toEqual([false, '20px', 0]);
  await context.close();
});

for (const width of [390, 1440]) {
  test.describe(`home motion at ${width}px`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    test('one word entrance per arrival, none after history or a live preference change', async ({ page }) => {
      await page.addInitScript(() => {
        document.addEventListener('animationstart', (event) => {
          if (event.animationName !== 'site-enter-word') return;
          const el = event.target as HTMLElement;
          el.dataset.starts = String(Number(el.dataset.starts ?? 0) + 1);
        });
      });
      const word = page.locator('h1 .word').first();
      await page.goto(home);
      await expect(word).toHaveAttribute('data-starts', '1');
      await expect(word).toHaveCSS('opacity', '1');
      await page.locator(`header a[href="${work}"]`).click();
      await expect(page).toHaveURL(new RegExp(`${work}$`));
      await expect(word).toHaveAttribute('data-starts', '1');
      await expect(word).toHaveCSS('opacity', '1');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(word).toHaveCSS('animation-name', 'none');
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await expect(word).toHaveCSS('animation-name', 'none');
      await expect(word).toHaveAttribute('data-starts', '1');
      for (const direction of ['goBack', 'goForward'] as const) {
        await page[direction]();
        await expect(root(page)).toHaveAttribute('data-arrival-static', '');
        await expect(word).toHaveCSS('animation-name', 'none');
        await expect(word).toHaveCSS('opacity', '1');
      }
    });

    test('the stepping stones pin, walk by their own travel, then release', async ({ page }) => {
      await page.goto(home);
      await page.evaluate(() => document.fonts.ready);
      const pin = page.locator('.path site-pin[data-ready]');
      const stage = pin.locator('[data-pin-stage]');
      const travel = await pin.evaluate((el) => el.clientHeight - el.firstElementChild!.clientHeight);
      expect(travel).toBeGreaterThan(0);
      // The pin is stepped (data-steps): scroll to its stops, where it rests (path.spec.ts tests the stepping).
      for (const p of [1 / 6, 3 / 6, 5 / 6, 1]) {
        await pin.evaluate((el, dy) => scrollBy(0, el.getBoundingClientRect().top + dy), Math.round(p * travel));
        await expect.poll(() => stage.evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--p')))).toBeCloseTo(p, 2);
        expect(Math.abs((await stage.boundingBox())!.y)).toBeLessThan(2);
      }
      await page.evaluate(() => scrollBy(0, 80));
      await expect.poll(async () => (await stage.boundingBox())!.y).toBeLessThan(-75);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(stage).toHaveCSS('position', 'static');
      await expect(stage).toHaveCSS('clip-path', 'none');
    });

    test('reduced motion keeps the stones in flow and the heading at rest', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(home);
      await expect(page.locator('.path site-pin > [data-pin-stage]')).toHaveCSS('position', 'static');
      await expect(page.locator('.path site-pin > [data-pin-stage]')).toHaveCSS('clip-path', 'none');
      await expect(page.locator('h1 .word').first()).toHaveCSS('opacity', '1');
      await expect(page.locator('site-reveal[data-pending], site-scene canvas')).toHaveCount(0);
    });

    test('the ship rail travels sideways while pinned, then releases', async ({ page }) => {
      await page.goto(home);
      await page.evaluate(() => document.fonts.ready);
      const runway = page.locator('.rail .runway');
      const stage = runway.locator('.stage');
      const steps = stage.locator('li');
      if (!await page.evaluate(() => CSS.supports('animation-timeline: view()'))) return expect(stage).toHaveCSS('position', 'static');
      const travel = await runway.evaluate((el) => el.clientHeight - el.firstElementChild!.clientHeight);
      expect(travel).toBeGreaterThan(0);
      const stageWidth = await stage.evaluate((el) => el.clientWidth);
      /** Scrolls to dy px into the travel, waits two frames, returns the first step's x and the last step's right edge. */
      const at = async (dy: number) => {
        await runway.evaluate((el, d) => scrollBy(0, el.getBoundingClientRect().top + d), Math.round(dy));
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        expect(Math.abs((await stage.boundingBox())!.y)).toBeLessThan(2);
        const first = (await steps.first().boundingBox())!;
        const last = (await steps.last().boundingBox())!;
        return { first: first.x, end: last.x + last.width };
      };
      // Pinned and still for the first stretch (the dwell is at least 6rem), then it moves only gently at first.
      const start = await at(0);
      expect(start.first).toBeGreaterThan(0);
      expect((await at(80)).first).toBeCloseTo(start.first, 0);
      const middle = await at(travel / 2);
      const end = await at(travel);
      expect(end.end).toBeCloseTo(stageWidth - start.first, 0);
      // Still again before it releases; the easing is symmetric, so the middle of the travel is half the way.
      expect((await at(travel - 80)).first).toBeCloseTo(end.first, 0);
      expect(Math.abs(middle.first - (start.first + end.first) / 2)).toBeLessThan(2);
      await at(travel);
      await page.evaluate(() => scrollBy(0, 200));
      await expect.poll(async () => (await stage.boundingBox())!.y).toBeLessThan(-150);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(stage).toHaveCSS('position', 'static');
      await expect(stage.locator('ol')).toHaveCSS('overflow-x', 'auto');
    });

    test('the marquee has a pause button that stops it, remembered for the visit (WCAG 2.2.2)', async ({ page }) => {
      await page.goto(home);
      const toggle = page.locator('[data-marquee-toggle]').first();
      const word = page.locator('.marquee li').first();
      await word.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await expect(toggle).toBeVisible();
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      await toggle.focus();
      await page.keyboard.press('Enter');
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
      await expect(word).toHaveCSS('animation-play-state', 'paused');
      // Both the loop and the scroll boost hold still.
      await expect.poll(() => word.evaluate((el) => el.getAnimations().map((a) => a.playState).join(' '))).toBe('paused paused');
      await page.reload();
      await expect(page.locator('[data-marquee-toggle]').first()).toHaveAttribute('aria-pressed', 'true');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(page.locator('[data-marquee-toggle]').first()).toBeHidden();
    });

    test('statement words are readable before they light up (contrast at the starting state)', async ({ page }) => {
      await page.goto(home);
      // Not scrolled into its range: every word is at the animation's first keyframe.
      const results = await new AxeBuilder({ page }).include('.statement').withRules(['color-contrast']).analyze();
      expect(results.violations.flatMap((v) => v.nodes.map((n) => n.failureSummary))).toEqual([]);
    });

    test('turning on reduced motion stills the marquee, statement and rail', async ({ page }) => {
      await page.goto(home);
      const word = page.locator('.marquee li').first();
      await word.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      // Its own loop on the document timeline (translate) and a scroll boost on the marquee's view timeline (transform).
      await expect.poll(() => word.evaluate((el) => el.getAnimations().map((a) => `${(a as CSSAnimation).animationName}:${a.timeline?.constructor.name}`).join(' ')))
        .toBe('site-marquee-loop:DocumentTimeline site-marquee-boost:ViewTimeline');
      await expect(word).toHaveCSS('animation-composition', 'replace');
      // It moves without scrolling.
      const x = (await word.boundingBox())!.x;
      await expect.poll(async () => (await word.boundingBox())!.x).toBeLessThan(x - 10);
      // Scrolling pushes it much further than two frames of its own loop would.
      const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await frames();
      const beforeScroll = (await word.boundingBox())!.x;
      await page.evaluate(() => scrollBy(0, 300));
      await frames();
      expect((await word.boundingBox())!.x).toBeLessThan(beforeScroll - 60);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const selector of ['.marquee li', '.statement .w', '.rail li']) {
        await expect(page.locator(selector).first()).toHaveCSS('animation-name', 'none');
      }
    });
  });
}

test('the print crop follows scroll only in supporting browsers', async ({ page }) => {
  await page.goto(work); // the ladder index: the last rung's drawn cover starts below the fold
  const photo = page.locator('[data-scroll-fx] :is(img, svg)').last();
  if (!await page.evaluate(() => CSS.supports('animation-timeline: view()'))) {
    return expect(photo).toHaveCSS('animation-name', 'none');
  }
  await expect(photo).toHaveCSS('animation-name', 'site-print');
  await expect.poll(() => photo.evaluate((img) => parseFloat(getComputedStyle(img).scale))).toBeGreaterThan(1.02);
  await photo.evaluate((img) => img.scrollIntoView({ block: 'start' }));
  await expect(photo).toHaveCSS('scale', '1');
});

test('the page does not rubber-band past its top and bottom, and keeps the sideways history swipe', async ({ page }) => {
  await page.goto(home);
  await expect(page.locator('html')).toHaveCSS('overscroll-behavior-y', 'none');
  await expect(page.locator('html')).toHaveCSS('overscroll-behavior-x', 'auto');
});
