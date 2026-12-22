// @ts-check
/**
 * Weighted scrolling, OFF by default (architecture: "Lenis is off by default").
 * Turn it on per page only when the concept needs it and real-device tests show it helps.
 * Fine pointers only; never under reduced motion; stepped from the shared ticker in milliseconds.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { prefersReducedMotion, onReducedMotionChange } from './reduced.js';

/** @param {AbortSignal} signal @returns {Lenis | null} */
export function enableLenis(signal) {
  if (prefersReducedMotion() || !matchMedia('(pointer: fine)').matches) return null;
  gsap.registerPlugin(ScrollTrigger);
  const lenis = new Lenis({ autoRaf: false, syncTouch: false, anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  /** @param {number} time */
  const step = (time) => lenis.raf(time * 1000); // GSAP ticks in seconds, Lenis wants ms
  gsap.ticker.add(step);
  gsap.ticker.lagSmoothing(0);
  const stop = () => {
    gsap.ticker.remove(step);
    lenis.destroy();
  };
  onReducedMotionChange((reduced) => reduced && stop(), signal);
  signal.addEventListener('abort', stop, { once: true });
  return lenis;
}
