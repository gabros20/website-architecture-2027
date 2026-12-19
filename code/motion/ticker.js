// @ts-check
/**
 * The one animation loop, built on gsap.ticker. Lenis and every scene subscribe here;
 * nothing else calls requestAnimationFrame directly.
 * Imported lazily (by site-scene and choreography), so pages without them never load GSAP.
 */
import { gsap } from 'gsap';

/** @typedef {(time: number, deltaTime: number, frame: number) => void} TickFn */

/** @type {import('../scenes/contract').Ticker} */
export const ticker = {
  add(fn) {
    gsap.ticker.add(fn);
    return () => gsap.ticker.remove(fn);
  },
  remove(fn) {
    gsap.ticker.remove(fn);
  },
};
