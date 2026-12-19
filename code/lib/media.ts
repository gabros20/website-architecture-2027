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

/** Immutable key from content bytes: originals/<sha256-12>/<name>. */
export function keyFor(sha256hex: string, filename: string): string {
  const name = filename.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  return `originals/${sha256hex.slice(0, 12)}/${name}`;
}
