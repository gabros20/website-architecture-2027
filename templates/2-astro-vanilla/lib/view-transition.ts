// Cross-document view transitions: the opt-in is written inline into every page's <head>, never left to a
// stylesheet. Measured on the starter (17 Dec 2026) over 12 header-link navigations: with the opt-in in the
// bundled stylesheet, Chrome ran a transition 0 times and Playwright's Chromium 5 times (at random); inline,
// 12 of 12 in both. Reduced motion turns transitions off. The hash is added to the CSP in astro.config.ts.
import { sha256 } from './csp.ts';

export const viewTransitionCSS =
  '@view-transition{navigation:auto}@media (prefers-reduced-motion:reduce){@view-transition{navigation:none}}';

export const viewTransitionHash = sha256(viewTransitionCSS);
