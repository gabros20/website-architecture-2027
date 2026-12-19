# How animated static sites orchestrate entrances and page transitions

18 December 2026 · Research for the starter's motion layer · Status: findings; the plan is in [Recommendation](#recommendation-for-the-starter)

## Why this research

On a link navigation the starter's headings "animate twice": the work-index heading appears, then seems to animate in again. On a refresh it looks right. This note records how well-made animated sites avoid that, from their shipped code and measurements, and what the starter should do.

## What we measured on the starter

- **The heading itself animates once.** In a plain Chrome with real prerendering (no DevTools attached), the heading's state goes from hidden to visible once, with and without prerender (prerendered page activated at 2,453 ms).
- **Two motions overlap on route change.** The ~250 ms root view-transition cross-fade moves the whole page while the heading's own fade-up (to ~700 ms) starts underneath it. A refresh has only the fade-up. That overlap is what reads as "twice".
- **The view-transition opt-in had to be inline** (pass 1): from the bundled stylesheet Chrome ran a transition on 0 of 12 navigations; inline, 12 of 12.
- **Automation can't test prerender.** Chrome reports `PrerenderingDisabledByDevTools` whenever DevTools or Playwright is attached. Prerender tests need a plain Chrome on an instrumented copy of `dist/` (see [Testing](#testing-what-automation-cant-see)).

## How we researched

| Source | What we did |
| --- | --- |
| 30 sites from the [Lenis showcase](https://lenis.dev/showcase), 61 from [Awwwards' Astro category](https://www.awwwards.com/websites/astro/) (86 after duplicates) | Ran a navigation probe in Chrome on each: stack and libraries from globals and shipped JS/CSS, hidden states, every frame of the heading on load, then a header-link click: same document or new document, view transition, overlays, heading frames after the click |
| 20 of them, by routing approach | Read their shipped bundles: MPA with native view transitions (7), Astro `<ClientRouter />` (7), Taxi/Barba/Swup (6) |
| 11 open-source animated Astro repositories | Read the source (Codrops Interlude, Shopify Horizon and others, below) |
| [REA-Web](https://github.com/Atharvsinh-codez/REA-Web) skills | Used `reverse-engineer-website`'s motion probe (`probe.mjs`) on the main sites, its Context.dev capture for screenshots of seven, and the method notes in `web-animations` and `design-to-code/references/motion.md` |

## What the survey found

Of the 56 Astro sites:

| Routing | Sites |
| --- | --- |
| Astro `<ClientRouter />` | 20 |
| Same-document router: Taxi 4, Barba 3, Swup 2, unidentified 8 | 17 |
| Separate documents (MPA) | 14, of which 5 run native view transitions |
| Unclear | 5 |

About half use GSAP and half Lenis; 32 show a preloader on first load, 19 an overlay during navigation, 21 set a class from an inline `<head>` script before first paint.

**No site in the sample sends Astro's hashed CSP.** The ClientRouter and router sites send no CSP, or one with `'unsafe-inline'`.

## The rule every good site follows

**One thing animates the arrival of a page.** Either the page transition is the arrival and the in-page entrance is off, or the transition is silenced and the site's own entrance runs alone, or the entrance waits until the transition has finished. No site that looks right lets the root cross-fade and a heading entrance run at the same time. The one ClientRouter site that does (rekhchandsahu.com starts its SplitText hero on `astro:page-load` during a 0.35 s cross-fade) shows exactly our double animation.

The second rule: **the decision is made before the first frame**, in a classic script in `<head>`, because whatever the first frame shows is what a view transition's live snapshot shows.

## Patterns, by routing approach

### Separate documents with native view transitions (our setup)

| Site | How arrival is owned |
| --- | --- |
| [tirus.app](https://tirus.app/) | Cross-fade owns in-site arrivals. A blocking classic head script marks the page `from-site` when `navigation.activation.from` exists and it's not a reload (falls back to `pagereveal` with a transition); CSS turns the entrance off under that class. A fresh visit or reload plays the word rise; an in-site click plays only the 360 ms cross-fade. Words are split in the HTML and animated by CSS. |
| [thelonelypixel.co.uk](https://www.thelonelypixel.co.uk/) | Own transition owns arrival. All `::view-transition-*` animation set to `none` (the native swap stays, the header is named), a canvas exit on the old page before `location.href`, and the new page starts covered. The arrival resolves a promise; the heading entrance and the reveals wait on it (then a double rAF). Gate classes from an inline head script, a 4 s timeout, catch handlers on every dynamic import, `pageshow.persisted` clean-up. |
| [madegood.space](https://madegood.space/) (Taxi, same-document transition) | Sequenced: the new heading stays hidden inside the cross-fade; its reveal starts right after the transition ends (measured 461 → 477 ms). |
| [nettiesbees.com](https://www.nettiesbees.com/) | Shared-element morph by naming the clicked product image in `pageswap`/`pagereveal` handlers. |
| [Shopify Horizon](https://github.com/shopify/horizon) (open source) | No JS entrance at all: CSS animation on `::view-transition-new(main-content)`, first paint held with `<link rel="expect" blocking="render">`, `pagereveal` handled in a classic inline script that "runs before modules". |

### Astro `<ClientRouter />`

The good ones silence Astro's animation (`transition:animate="none"` on `<html>`, `::view-transition-*{animation:none}`), wrap `event.loader` in `astro:before-preparation` so the swap waits for both the fetch and the exit, persist an overlay (`transition:persist`), and start the next page's entrance from the overlay's timeline or after `viewTransition.finished` (carterogunsola.com, slateteams.com, [codrops/interlude](https://github.com/codrops/interlude)). Per-page set-up runs on `astro:page-load` with clean-up on `astro:before-swap` (ScrollTrigger kill, `gsap.context().revert()`, Lenis destroy, `AbortController`); every site needs a start-once guard because `astro:page-load` also fires on first load, after `window.load`.

Cost: the hashed CSP (Astro doesn't support it with ClientRouter), 15–20 KB of router, manual clean-up of everything, and watchdogs because a hung exit blocks navigation.

### Taxi, Barba, Swup

Leave is awaited, then swap, then enter: content.software fades the old view out (~460 ms), swaps, fades the new one in; mathi.jp shows a curtain between. Each page's modules are created in the renderer's enter and destroyed in its leave (the equivalent of `connectedCallback`/`disconnectedCallback`). Heading entrances wait on a "transition over" promise.

Cost: 4–9 KB gzip of router plus a rewritten component lifecycle; prerendered pages are never used (clicks are intercepted); back/forward becomes `popstate` re-rendering instead of bfcache; scroll restoration, focus and page announcements are hand-built (only madegood did them); inline scripts in swapped HTML don't run.

## Recurring techniques worth keeping

1. **A gate class from a classic inline head script**, skipped under reduced motion; every hidden state depends on it, so a visitor without JavaScript sees everything (`tlp-hi`, `js`, `data-load-motion`).
2. **A failsafe for every hidden state**: a CSS animation that shows it after 3–5 s, a `setTimeout` in the head script, and catch handlers on dynamic imports.
3. **An arrival promise** that entrances await (`window.tlpPtIn`, `transitionOver`, `aestra:ready`). With native transitions this is `pagereveal` → `event.viewTransition.finished`, or immediately when there is none.
4. **First load and in-site arrival are different cases**, told apart before first paint with `navigation.activation` (`from`, `navigationType`) or `pagereveal`'s `viewTransition`.
5. **Hide without moving layout**: transparent text colour or `visibility:hidden` (TLP, content.software), never `display:none`.
6. **Split words at build time for the main heading** and animate them with CSS keyframes (tirus, nettiesbees). REA's motion notes add why: JavaScript `requestAnimationFrame` animation drops frames while the browser is busy navigating; CSS and WAAPI animations don't.
7. **Wait for fonts, capped**: `Promise.race([document.fonts.ready, timeout(1–1.5 s)])` before measuring text.
8. **Set-up must be idempotent**: start-once flags, `data-*-done` attributes, revert a split before splitting again, `gsap.context().revert()` before re-mounting.
9. **bfcache**: on `pageshow` with `persisted`, clear transitional classes and overlays so a restored page isn't frozen mid-exit.
10. **Reduced motion**: the view-transition opt-in inside `prefers-reduced-motion: no-preference` (a global `* { animation-duration: .01ms }` doesn't reach `::view-transition-*`), and no hidden states at all.

## Pitfalls seen in code and issues

- `astro:page-load` and Swup's `page:view` fire after the new content is already visible; `gsap.from` there is a guaranteed flash ([swup hooks](https://github.com/swup/docs/blob/main/src/docs/lifecycle/hooks.md)).
- Barba's `once()` also runs `beforeEnter`/`afterEnter`, so pages initialise twice on first load unless guarded.
- Hidden states without a gate (`[data-intro]{opacity:0}` with no `js` class) leave no-JS visitors with a blank page (film.4wide.jp, rekhchandsahu.com).
- A click on a link to the current page replays transitions ([astro#14034](https://github.com/withastro/astro/issues/14034)).

## Recommendation for the starter

Keep separate documents and native view transitions. They keep the hashed CSP, speculation-rules prerender, bfcache, native focus and announcements, and no router lifecycle. The research shows the double animation is an orchestration fault, not a reason to add a router.

Rebuild the motion layer around **one owner of arrival, decided before the first frame**:

1. **Motion gate** (`lib/motion-gate.ts`, a classic inline script, hashed in the CSP, first in `<head>` after the CSP): unless motion is reduced, sets `html[data-motion]`; classifies the arrival (`navigation.activation`: fresh load, reload, in-site, back/forward); exposes one arrival promise that resolves on `pagereveal`, after `viewTransition.finished` when a transition runs (so a prerendered page waits for activation); sets `html[data-arrived]` then; a 3 s timeout resolves it anyway.
2. **Arrival modes**, chosen per site in config:
   - `leave-enter` (default): the old page fades out (`::view-transition-old(root)`), the new page appears without a fade (`::view-transition-new(root){animation:none}`) with its entrances held, and entrances start at `data-arrived`. One exit, then one entrance: the router sites' sequence, natively.
   - `crossfade`: the cross-fade owns in-site arrivals; entrances play only on a fresh load or reload (tirus).
   - `custom`: all view-transition animation off; a scene or curtain owns arrival (TLP).
3. **Hero heading split at build time** (an Astro component writes word spans with `--i` indices); a CSS keyframe rise, `paused` until `html[data-arrived]`. No JavaScript is needed for the hero, so nothing waits for GSAP, and the animation runs off the main thread.
4. **Reveals below the fold**: one `IntersectionObserver`, armed after arrival, toggling a `data-revealed` attribute once; hidden only under `html[data-motion]`; a CSS failsafe; already-visible content is never hidden again (latch).
5. **Choreography with GSAP** registers with a small conductor that awaits the arrival promise; elements keep `connectedCallback`/`disconnectedCallback` with `gsap.context()` clean-up.
6. **Scene hand-off**: the canvas's first frame matches the poster (today `ink-reveal` starts at `uProgress` 0.35 over a finished poster).
7. **bfcache and back/forward**: restored or history arrivals show the final state; `pageshow.persisted` clears transitional state.

## Testing what automation can't see

- Playwright covers arrival classification, no visible → hidden → visible flips (frame sampling), 12 of 12 transitions, reduced motion, no JavaScript, failed scripts.
- **Prerender** needs a plain Chrome without DevTools: launch `--headless=new --user-data-dir=<tmp>` on a copy of `dist/` with the CSP removed and a probe script first in `<head>` that samples every frame and posts results with `navigator.sendBeacon` to a small local server; add an `eagerness: "immediate"` rule and a scripted link click.

## Sources

- Sites: [tirus.app](https://tirus.app/), [thelonelypixel.co.uk](https://www.thelonelypixel.co.uk/), [madegood.space](https://madegood.space/), [nettiesbees.com](https://www.nettiesbees.com/), [supereightstudio.com](https://supereightstudio.com/), [projectpharos.xyz](https://projectpharos.xyz/), [xavinogueres.com](https://xavinogueres.com/), [carterogunsola.com](https://carterogunsola.com/), [maisonmg.events](https://www.maisonmg.events/en/), [slateteams.com](https://slateteams.com/), [rekhchandsahu.com](https://rekhchandsahu.com/), [studioloum.com](https://www.studioloum.com/), [yassinecreative.dev](https://yassinecreative.dev/), [pechschwarz.com](https://pechschwarz.com/), [content.software](https://content.software/), [genomines.com](https://www.genomines.com/), [mathi.jp](https://mathi.jp/), [mayprosperi.com](https://mayprosperi.com/), [film.4wide.jp](https://film.4wide.jp/)
- Repositories: [codrops/interlude](https://github.com/codrops/interlude), [codrops/isle-thorne-collective](https://github.com/codrops/isle-thorne-collective), [shopify/horizon](https://github.com/shopify/horizon), [Whyukim/astro-transition-lab](https://github.com/Whyukim/astro-transition-lab), [mieras/astro-gsap-page-transitions](https://github.com/mieras/astro-gsap-page-transitions), [Ibaliqbal/codrops-barbajs-page-transition](https://github.com/Ibaliqbal/codrops-barbajs-page-transition), [BamoJ/playfight-2k26](https://github.com/BamoJ/playfight-2k26), [byfourthwall/fw-stack](https://github.com/byfourthwall/fw-stack)
- Docs: [Chrome: cross-document view transitions](https://developer.chrome.com/docs/web-platform/view-transitions/cross-document), [Chrome: consistent cross-document transitions](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/consistent-cross-document-transitions), [MDN: pagereveal](https://developer.mozilla.org/en-US/docs/Web/API/Window/pagereveal_event), [MDN: ViewTransition.finished](https://developer.mozilla.org/en-US/docs/Web/API/ViewTransition/finished), [MDN: Navigation.activation](https://developer.mozilla.org/en-US/docs/Web/API/Navigation/activation), [GSAP: avoiding FOUC](https://gsap.com/resources/fouc/), [swup lifecycle hooks](https://github.com/swup/docs/blob/main/src/docs/lifecycle/hooks.md)
- Tools: [REA-Web](https://github.com/Atharvsinh-codez/REA-Web) (`reverse-engineer-website` probe and capture, `web-animations`)
