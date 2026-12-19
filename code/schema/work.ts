import { z } from 'zod';
import { Id, Seo, Slug } from './common.ts';

/** content/works/<id>/meta.json: facts shared by every language. */
export const WorkMetaSchema = z.object({
  year: z.int().min(1990).max(2100),
  client: Id,
  services: z.array(Id).min(1),
  cover: Id,
  scene: Id.optional(),
  theme: z.string().default('paper'),
  featured: z.boolean().default(false),
  order: z.int().default(100),
  status: z.enum(['published', 'draft']),
  sourceLocale: z.string(),
  /** Explicit opt-out: the item exists only in these languages. */
  locales: z.array(z.string()).min(1).optional(),
}).strict();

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
