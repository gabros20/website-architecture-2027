// @ts-check
/**
 * Scene registry: scene id → lazy loader. Each entry becomes its own chunk.
 * List only implemented scenes. Never import a scene statically anywhere (asset-isolation test).
 * @type {Record<string, () => Promise<import('./contract').SceneModule>>}
 */
export const scenes = {
  'stepping-stones': () => import('./stepping-stones/index.js'),
  'chair-turn': () => import('./chair-turn/index.js'),
  'ink-reveal': () => import('./ink-reveal/index.js'),
  'fluted-glass': () => import('./fluted-glass/index.js'),
  'halftone-print': () => import('./halftone-print/index.js'),
  'dither-develop': () => import('./dither-develop/index.js'),
};
