import { z } from 'zod';
import { Id, Localized, Seo, Slug } from './common.ts';

/** content/works/<id>/meta.json: facts shared by every language. */
export const WorkMetaSchema = z.object({
  year: z.int().min(1990).max(2100).optional(),
  client: Id.optional(),
  services: z.array(Id).min(1).optional(),
  /** A photograph. Optional when `rung` is set: the card and the page head then draw `RungCover`. */
  cover: Id.optional(),
  /** Rung of the complexity ladder, 0 (one .html file) to 5 (full-stack framework). Draws the cover instead of a photograph. */
  rung: z.int().min(0).max(5).optional(),
  /** Header facts that replace Client / Year / Services (for example Rung, Framework JavaScript sent, Adds). */
  facts: z.array(z.object({ label: Localized, value: Localized }).strict()).min(1).max(4).optional(),
  scene: Id.optional(),
  theme: z.string().default('paper'),
  featured: z.boolean().default(false),
  order: z.int().default(100),
  status: z.enum(['published', 'draft']),
  sourceLocale: z.string(),
  /** Explicit opt-out: the item exists only in these languages. */
  locales: z.array(z.string()).min(1).optional(),
}).strict().refine((m) => m.cover !== undefined || m.rung !== undefined, { error: 'a work needs a cover or a rung' });

/** content/works/<id>/<locale>.mdx frontmatter: localized prose only. */
export const WorkProseSchema = z.object({
  slug: Slug,
  title: z.string().min(1).max(90),
  summary: z.string().min(20).max(220),
  seo: Seo,
  altOverrides: z.record(Id, z.string()).optional(),
  sourceHash: z.string().optional(),
}).strict();

export type WorkMeta = z.infer<typeof WorkMetaSchema>;
export type WorkProse = z.infer<typeof WorkProseSchema>;
