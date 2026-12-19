// Image pipeline wiring: media id → manifest entry → source the Astro image service can optimise.
// Local driver: originals in tests/fixtures/media-store (no credentials). R2 driver: MEDIA_ORIGIN + key.
import type { ImageMetadata } from 'astro';
import { content } from './site.ts';
import { mediaById } from '../../lib/media.ts';

const local = import.meta.glob<{ default: ImageMetadata }>('/tests/fixtures/media-store/originals/**/*.{jpg,jpeg,png,webp,avif}', { eager: true });
const MEDIA_ORIGIN = import.meta.env.MEDIA_ORIGIN as string | undefined;

export function imageSource(id: string): { src: ImageMetadata | string; width: number; height: number; item: ReturnType<typeof mediaById> } {
  const item = mediaById(content, id);
  const localHit = local[`/tests/fixtures/media-store/${item.key}`];
  if (localHit) return { src: localHit.default, width: item.width, height: item.height, item };
  if (MEDIA_ORIGIN) return { src: `${MEDIA_ORIGIN}/${item.key}`, width: item.width, height: item.height, item };
  throw new Error(`Media "${id}" (${item.key}) is not in the local store and MEDIA_ORIGIN is not set`);
}
