// Shared building blocks. Plain zod only: no astro:content, no astro/zod (Astro boundary rule).
import { z } from 'zod';

/** A string per language, keyed by locale code. Completeness is checked against site.json in lib/checks.ts. */
export const Localized = z.record(z.string(), z.string().min(1));
export type Localized = z.infer<typeof Localized>;

/** Lowercase a-z0-9 words joined by single hyphens; no slashes, dots or empty segments. */
export const Slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: 'slug must be lowercase a-z0-9 words joined by single hyphens' });

/** A route key: `page:<key>` or `work:<id>`. URLs are never stored in content. */
export const RouteKey = z.string().regex(/^(page|work):[a-z0-9-]+$/, { error: 'route must look like page:<key> or work:<id>' });

export const Id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: 'id must be lowercase a-z0-9 words joined by hyphens' });

export const Seo = z.object({
  title: z.string().optional(),
  description: z.string().min(50).max(170),
});
