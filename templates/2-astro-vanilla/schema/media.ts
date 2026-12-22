import { z } from 'zod';
import { Id } from './common.ts';

export const MediaItem = z.object({
  id: Id,
  /** Immutable storage key: originals/<sha256-12>/<name>.<ext>. Never reused for different bytes. */
  key: z.string().regex(/^originals\/[a-f0-9]{12}\/[a-z0-9._-]+$/, { error: 'key must be originals/<sha256-12>/<name>' }),
  kind: z.enum(['image', 'video', 'model']),
  width: z.int().positive(),
  height: z.int().positive(),
  /** Focal point as fractions of width and height, for crops. */
  focal: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]).default([0.5, 0.5]),
  /** Alt text per language; an empty string means decorative. Required for every enabled language once published. */
  alt: z.record(z.string(), z.string()),
  credit: z.string().optional(),
  streamId: z.string().optional(),
}).strict();

export const MediaManifestSchema = z.object({ items: z.array(MediaItem) }).strict();
export type MediaItem = z.infer<typeof MediaItem>;
export type MediaManifest = z.infer<typeof MediaManifestSchema>;
