import { z } from 'zod';
import { Id, RouteKey, Seo } from './common.ts';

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
  more: z.object({ route: RouteKey, label: z.string().min(1).max(40) }).strict().optional(),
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
  /** Print "JavaScript for this effect: 0 bytes" under it: true by construction (CSS only), held by the isolation test. */
  meter: z.boolean().optional(),
}).strict();

/** A shader scene in its own section, with its poster in the HTML. */
export const SceneSection = z.object({
  ...base,
  type: z.literal('scene'),
  scene: Id,
  load: z.enum(['visible', 'interaction']).default('visible'),
  media: Id.optional(),
  caption: z.string().max(160).optional(),
  /** Print the scene's bill under it, measured in the reader's browser (elements/site-meter.js). */
  meter: z.boolean().optional(),
}).strict();

export const TurntableSection = z.object({
  ...base,
  type: z.literal('turntable'),
  heading: z.string().min(1).max(60),
  caption: z.string().min(1).max(90),
  alt: z.string().min(1).max(180),
  meter: z.boolean().optional(),
}).strict();

/** A pinned rail: vertical scroll moves a row of steps sideways (view timeline); a scrollable row without motion. */
export const RailSection = z.object({
  ...base,
  type: z.literal('rail'),
  heading: z.string().min(1).max(90),
  steps: z.array(z.object({
    media: Id.optional(),
    /** A command or path shown in a code block in place of a photograph. */
    code: z.string().min(1).max(80).optional(),
    title: z.string().min(1).max(60),
    text: z.string().max(160),
  }).strict().refine((s) => s.media || s.code, { error: 'a rail step needs media or code' })).min(3).max(8),
}).strict();

/** Photographs in columns that drift at different speeds while the section crosses the viewport (CSS only). */
export const GallerySection = z.object({
  ...base,
  type: z.literal('gallery'),
  heading: z.string().max(90).optional(),
  media: z.array(Id).min(3).max(9),
}).strict();

/** What a live figure measures in the reader's browser. Closed list: the meter (task B4) implements each key. */
export const LiveKey = z.enum([
  'page.html', 'page.js.initial', 'page.js.later', 'page.css', 'page.img', 'page.font', 'page.total', 'page.requests',
  'paint.fcp', 'paint.lcp', 'scenes.count', 'frames.longest',
]);
/** A budget from budgets.json, resolved at build so a budget is never typed into content. */
export const BudgetRef = z.enum(['home.js', 'content.js', 'contact.js', 'case-study.js', 'css', 'sharedCss', 'lcpImage']);

/** Tiles of numbers: build facts (content/shared/facts.json) and, later, live figures from the page meter. */
export const FiguresSection = z.object({
  ...base,
  type: z.literal('figures'),
  heading: z.string().min(1).max(90),
  intro: z.string().max(240).optional(),
  note: z.string().max(240).optional(),
  /** A table of every file the page loaded, filled by the meter (needs a live item). */
  files: z.boolean().optional(),
  items: z.array(z.object({
    label: z.string().min(1).max(60),
    fact: Id.optional(),
    live: LiveKey.optional(),
    budget: BudgetRef.optional(),
  }).strict().refine((i) => i.fact !== undefined || i.live !== undefined, { error: 'a figure needs a fact or a live key' })).min(2).max(9),
}).strict();

/** Bars and a table that put the same measure side by side across two or three series (one fact per series). */
export const CompareSection = z.object({
  ...base,
  type: z.literal('compare'),
  heading: z.string().min(1).max(90),
  intro: z.string().max(240).optional(),
  series: z.array(z.object({ label: z.string().min(1).max(30) }).strict()).min(2).max(3),
  rows: z.array(z.object({ label: z.string().min(1).max(60), facts: z.array(Id).min(2).max(3) }).strict()).min(1).max(10),
  note: z.string().max(320).optional(),
  more: z.object({ route: RouteKey, label: z.string().min(1).max(40) }).strict().optional(),
}).strict().refine((c) => c.rows.every((r) => r.facts.length === c.series.length), { error: 'every row needs one fact per series' });

/** A ruled list of terms: values, risks, checks, folders, jobs and limits. `ref` is a repository path, set as code. */
export const LedgerSection = z.object({
  ...base,
  type: z.literal('ledger'),
  heading: z.string().min(1).max(90),
  intro: z.string().max(240).optional(),
  rows: z.array(z.object({
    term: z.string().min(1).max(80),
    text: z.string().min(1).max(320),
    proof: z.string().max(160).optional(),
    ref: z.string().min(1).optional(),
    to: RouteKey.optional(),
    anchor: Id.optional(),
  }).strict().refine((r) => r.anchor === undefined || r.to !== undefined, { error: 'anchor needs a route (to)' })).min(1).max(12),
}).strict();

/** The 80-files argument as a picture: two columns of copy, a grid of `pages × languages` glyphs, one template glyph. */
export const MultiplySection = z.object({
  ...base,
  type: z.literal('multiply'),
  heading: z.string().min(1).max(90),
  works: z.object({ label: z.string().min(1).max(40), text: z.string().min(1).max(240) }).strict(),
  breaks: z.object({ label: z.string().min(1).max(40), text: z.string().min(1).max(320) }).strict(),
  /** Pages per language; the grid draws `pages × languages` glyphs, the first `pages` in the first language. */
  pages: z.int().min(2).max(60),
  languages: z.int().min(2).max(4),
  byHand: z.string().min(1).max(160),
  shared: z.string().min(1).max(160),
  /** A fact holding the total; the build fails when it disagrees with `pages × languages`. */
  fact: Id.optional(),
  /** "JavaScript for this effect: 0 bytes" under the section (CSS only). */
  meter: z.boolean().optional(),
}).strict();

/** Questions asked from the top: the first yes picks the rung. Radio inputs and `:has()`, no script. */
export const LadderSection = z.object({
  ...base,
  type: z.literal('ladder'),
  heading: z.string().min(1).max(90),
  intro: z.string().min(1).max(240),
  /** `work` is the rung page that a yes leads to. */
  questions: z.array(z.object({ text: z.string().min(1).max(120), work: Id }).strict()).min(1).max(6),
  /** The rung page when every answer is no. */
  otherwise: Id,
  /** Rung pages (work ids), lowest rung first. */
  rungs: z.array(Id).min(2).max(7),
  notReasons: z.object({ label: z.string().min(1).max(60), items: z.array(z.string().min(1).max(60)).min(1).max(12) }).strict().optional(),
  yes: z.string().min(1).max(30),
  no: z.string().min(1).max(30),
  reset: z.string().min(1).max(30),
  /** "JavaScript for this effect: 0 bytes" under the section (CSS only). */
  meter: z.boolean().optional(),
}).strict();

/**
 * The ladder as stepping stones: a pinned 3D stage (`scene`) walks the camera stone to stone while the matching step
 * lights up (CSS from the pin's --p). `value` is the framework JavaScript of that step in KB, drawn as the red block
 * on its stone; `open` draws it hatched ("at least"); `here` rings the stone this site stands on.
 */
export const PathSection = z.object({
  ...base,
  type: z.literal('path'),
  heading: z.string().min(1).max(60),
  intro: z.string().min(1).max(240),
  scene: Id,
  steps: z.array(z.object({
    work: Id.optional(),
    title: z.string().min(1).max(40),
    text: z.string().min(1).max(120),
    figure: z.string().min(1).max(60),
    value: z.number().min(0).max(1000),
    open: z.boolean().optional(),
    here: z.boolean().optional(),
  }).strict()).min(3).max(8),
  caption: z.string().min(1).max(200),
  alt: z.string().min(1).max(180),
  more: z.object({ route: RouteKey, label: z.string().min(1).max(40) }).strict().optional(),
  meter: z.boolean().optional(),
}).strict().refine((s) => s.steps.filter((x) => x.here).length <= 1, { message: 'at most one step can be `here`' });

/** Adding a section type = a schema here + a component in src/components/sections + a line in AGENTS.md. */
export const Section = z.discriminatedUnion('type', [
  HeroSection, TextSection, PhotographSection, FeaturedWorkSection, WorkGridSection, CtaSection, ContactSection,
  MarqueeSection, StatementSection, SceneSection, TurntableSection, RailSection, GallerySection,
  FiguresSection, CompareSection, LedgerSection, MultiplySection, LadderSection, PathSection,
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
