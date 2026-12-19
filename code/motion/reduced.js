// @ts-check
/**
 * Reduced-motion state that follows the user's setting live.
 * Reduced motion means: no smoothing, no parallax, no autoplaying scenes; content stays fully visible.
 */
const query = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

/** @returns {boolean} */
export function prefersReducedMotion() {
  return !!query?.matches;
}

/**
 * Calls `fn` whenever the preference changes. Returns an unsubscribe function.
 * @param {(reduced: boolean) => void} fn
 * @param {AbortSignal} [signal]
 */
export function onReducedMotionChange(fn, signal) {
  if (!query) return () => {};
  /** @param {MediaQueryListEvent} e */
  const handler = (e) => fn(e.matches);
  query.addEventListener('change', handler, { signal });
  return () => query.removeEventListener('change', handler);
}
