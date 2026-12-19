// Hashes for the exact inline strings the layout writes into <head>; astro.config.ts adds them to the CSP.
import { createHash } from 'node:crypto';

export const sha256 = (source: string): `sha256-${string}` =>
  `sha256-${createHash('sha256').update(source).digest('base64')}`;
