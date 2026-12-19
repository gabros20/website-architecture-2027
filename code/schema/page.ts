import { z } from 'zod';
import { Id, Seo } from './common.ts';

const base = { id: Id };

export const HeroSection = z.object({
  ...base,
  type: z.literal('hero'),
  eyebrow: z.string().max(60).optional(),
  heading: z.string().min(1).max(90),
  lede: z.string().max(240).optional(),
  scene: z.object({ id: Id, load: z.enum(['visible', 'interaction']), media: Id.optional() }).optional(),
}).strict();

export const TextSection = z.object({
  ...base,
  type: z.literal('text'),
  heading: z.string().max(90).optional(),
  paragraphs: z.array(z.string().min(1)).min(1),
  studioLink: z.boolean().optional(),
}).strict();

export const PhotographSection = z.object({
  ...base,
  type: z.literal('photograph'),
  media: Id,
  pinned: z.boolean().default(false),
}).strict();

export const FeaturedWorkSection = z.object({
  ...base,
  type: z.literal('featured-work'),
  heading: z.string().max(90),
  works: z.array(Id).optional(),
}).strict();

export const WorkGridSection = z.object({ ...base, type: z.literal('work-grid') }).strict();

export const CtaSection = z.object({ ...base, type: z.literal('cta'), cta: Id }).strict();

export const ContactSection = z.object({
  ...base,
  type: z.literal('contact'),
  heading: z.string().max(90),
  paragraphs: z.array(z.string()).default([]),
  email: z.email(),
  address: z.string().optional(),
}).strict();

/** A line of words that runs sideways on its own and faster while the page scrolls past (site-marquee; still under reduced motion). */
export const MarqueeSection = z.object({
  ...base,
  type: z.literal('marquee'),
  items: z.array(z.string().min(1).max(40)).min(2).max(12),
  reverse: z.boolean().default(false),
}).strict();

/** A large statement whose lines darken as they cross the viewport (scroll-driven, CSS only). */
export const StatementSection = z.object({
  ...base,
  type: z.literal('statement'),
  eyebrow: z.string().max(60).optional(),
  text: z.string().min(1).max(320),
}).strict();

/** A shader scene in its own section, with its poster in the HTML. */
export const SceneSection = z.object({
  ...base,
  type: z.literal('scene'),
  scene: Id,
  load: z.enum(['visible', 'interaction']).default('visible'),
  media: Id.optional(),
  caption: z.string().max(160).optional(),
}).strict();

export const TurntableSection = z.object({
  ...base,
  type: z.literal('turntable'),
  heading: z.string().min(1).max(60),
  caption: z.string().min(1).max(90),
  alt: z.string().min(1).max(180),
}).strict();

/** A pinned rail: vertical scroll moves a row of steps sideways (view timeline); a scrollable row without motion. */
export const RailSection = z.object({
  ...base,
  type: z.literal('rail'),
  heading: z.string().min(1).max(90),
  steps: z.array(z.object({ media: Id, title: z.string().min(1).max(60), text: z.string().max(160) }).strict()).min(3).max(8),
}).strict();

/** Photographs in columns that drift at different speeds while the section crosses the viewport (CSS only). */
export const GallerySection = z.object({
  ...base,
  type: z.literal('gallery'),
  heading: z.string().max(90).optional(),
  media: z.array(Id).min(3).max(9),
}).strict();

/** Adding a section type = a schema here + a component in src/components/sections + a line in AGENTS.md. */
export const Section = z.discriminatedUnion('type', [
  HeroSection, TextSection, PhotographSection, FeaturedWorkSection, WorkGridSection, CtaSection, ContactSection,
  MarqueeSection, StatementSection, SceneSection, TurntableSection, RailSection, GallerySection,
]);
export type Section = z.infer<typeof Section>;
export const SECTION_TYPES = Section.options.map((o) => o.shape.type.value);

/** content/pages/<key>/<locale>.json */
export const PageSchema = z.object({
  slug: z.union([z.literal(''), z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)]),
  title: z.string().min(1).max(90),
  seo: Seo,
  sourceHash: z.string().optional(),
  /** Set to false (with a reason) only when the languages deliberately differ in structure. */
  parity: z.literal(false).optional(),
  parityReason: z.string().optional(),
  sections: z.array(Section).min(1),
}).strict().refine((p) => p.parity !== false || !!p.parityReason, { error: 'parity: false needs a parityReason' });

export type Page = z.infer<typeof PageSchema>;
