// Speculation rules: prerender likely next pages on hover/press in Chromium; other browsers ignore them.
// The exact string is written into the layout and its hash is added to the CSP in astro.config.ts.
import { sha256 } from './csp.ts';

export const speculationRules = JSON.stringify({
  prerender: [{ where: { and: [{ href_matches: '/*' }, { not: { href_matches: '/*.md' } }] }, eagerness: 'moderate' }],
});

export const speculationHash = sha256(speculationRules);
