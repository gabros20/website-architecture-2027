import { z } from 'zod';
import { Id, Localized, Slug } from './common.ts';

export const SiteSchema = z.object({
  name: Localized,
  origin: z.url().refine((u) => !u.endsWith('/'), { error: 'origin has no trailing slash' }),
  locales: z.array(z.string().regex(/^[a-z]{2}$/)).min(1),
  defaultLocale: z.string(),
  sourceLocale: z.string(),
  localeNames: Localized,
  segments: z.record(z.string(), z.record(z.string(), Slug)),
  requiredPages: z.array(z.string()),
  /** Media id of the picture that a shared link shows. A case study shows its cover. */
  share: Id,
  /** Route key or kind → budget template (see budgets.json). */
  templates: z.record(z.string(), z.enum(['home', 'content', 'contact', 'case-study'])),
  /**
   * How a page arrives from a link on this site (styles/motion.css, motion/gate.js). leave-enter: the old page
   * fades out, then the new page's entrances run. crossfade: the browser's cross-fade alone; entrances play
   * only on a fresh visit or reload.
   */
  motion: z.object({ arrival: z.enum(['leave-enter', 'crossfade']) }).default({ arrival: 'leave-enter' }),
}).refine((s) => s.locales.includes(s.defaultLocale), { error: 'defaultLocale must be one of locales' })
  .refine((s) => s.locales.includes(s.sourceLocale), { error: 'sourceLocale must be one of locales' });

export type Site = z.infer<typeof SiteSchema>;
