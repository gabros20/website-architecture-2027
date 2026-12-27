// Media manifest helpers. Storage drivers resolve immutable keys to bytes or URLs; content only knows ids.
import type { Content } from './content.ts';
import type { MediaItem } from '../schema/media.ts';

export const LOCAL_STORE = 'tests/fixtures/media-store';

export function mediaById(content: Pick<Content, 'media'>, id: string): MediaItem {
  const item = content.media.items.find((m) => m.id === id);
  if (!item) throw new Error(`Unresolved media id "${id}"`);
  return item;
}

/** Alt text for a locale, with a per-page override (altOverrides in a case study's frontmatter). */
export function altFor(item: MediaItem, locale: string, overrides?: Record<string, string>): string {
  return overrides?.[item.id] ?? item.alt[locale] ?? '';
}

/** The widths to offer: those that the photograph has, and its own where it is narrower than the widest one asked for. */
export function widthsFor(own: number, wanted: number[]): number[] {
  return [...wanted.filter((w) => w < own), Math.min(own, Math.max(...wanted))]
    .filter((w, i, all) => all.indexOf(w) === i);
}

/** Where to crop, in the words that the image service knows: the third of the picture that its focal point is in. */
export function cropAt([x, y]: MediaItem['focal']): string {
  const third = (at: number, start: string, end: string) => (at < 1 / 3 ? start : at > 2 / 3 ? end : '');
  return `${third(x, 'left', 'right')} ${third(y, 'top', 'bottom')}`.trim() || 'center';
}

/** Immutable key from content bytes: originals/<sha256-12>/<name>. */
export function keyFor(sha256hex: string, filename: string): string {
  const name = filename.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  return `originals/${sha256hex.slice(0, 12)}/${name}`;
}
