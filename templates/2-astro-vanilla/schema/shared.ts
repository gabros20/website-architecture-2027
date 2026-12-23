import { z } from 'zod';
import { Id, Localized, RouteKey } from './common.ts';

const Link = z.object({ route: RouteKey, label: Localized }).strict();

export const NavSchema = z.object({ items: z.array(Link) }).strict();
/** A footer link leads to a page of this site (route) or to another site (url: one address, or one per language). */
const Https = z.url({ protocol: /^https$/ });
const Outside = z.object({ url: z.union([Https, z.record(z.string(), Https)]), label: Localized }).strict();
export const FooterSchema = z.object({ note: Localized, links: z.array(z.union([Link, Outside])) }).strict();
export const CtasSchema = z.object({
  items: z.array(z.object({ id: Id, heading: Localized, text: Localized, label: Localized, route: RouteKey }).strict()),
}).strict();
export const ServicesSchema = z.object({ items: z.array(z.object({ id: Id, name: Localized }).strict()) }).strict();
export const ClientsSchema = z.object({ items: z.array(z.object({ id: Id, name: z.string() }).strict()) }).strict();

/** Interface strings: flat key → string. Key-set equality across languages is checked in lib/checks.ts. */
export const StringsSchema = z.record(z.string().regex(/^[a-zA-Z0-9]+$/), z.string().min(1));

export const GlossarySchema = z.object({
  terms: z.array(z.record(z.string(), z.string())),
  tone: z.record(z.string(), z.string()),
});

/** Units a fact may carry. `count` and `score` print without a unit. KB means KiB of brotli, as in budgets.json. */
export const FactUnit = z.enum(['KB', 'KiB', 'MiB', 'Mbit/s', 'bytes', 'ms', 's', 'count', 'score']);

/**
 * Machine-readable check of a fact (scripts/check-facts.ts):
 * budget:<template>.<js|jsLater|css|lcpImage>, budget:sharedCss, budget:scene.<id>, bench:<json path into
 * src/lab/benchmarks/3d-scroll.json> or count:<fixtures|routes|sectionTypes|scenes>.
 */
export const FactCheck = z.string().regex(
  /^(?:budget:(?:home|case-study|content|contact|404)\.(?:js|jsLater|css|lcpImage)|budget:sharedCss|budget:scene\.[a-z0-9-]+|bench:[A-Za-z0-9_.[\]]+|count:(?:fixtures|routes|sectionTypes|scenes))$/,
  { error: 'check must be budget:<template>.<js|jsLater|css|lcpImage>, budget:sharedCss, budget:scene.<id>, bench:<json path> or count:<fixtures|routes|sectionTypes|scenes>' },
);

/** One number the site prints. Sections point at it by id and never type the number (spec principle 3). */
export const FactSchema = z.object({
  id: Id,
  /** Omitted only for count: checks, where the build counts the value. */
  value: z.number().optional(),
  /** Overrides the printed number (a range such as "99–100", or a rounded figure). */
  text: z.string().min(1).optional(),
  unit: FactUnit,
  /** ISO date the number was measured. */
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'asOf must be an ISO date (YYYY-MM-DD)' }),
  /** A path in the repository (relative to its root), optionally with #anchor. Printed under the number. */
  source: z.string().min(1),
  check: FactCheck.optional(),
  label: Localized,
}).strict().refine((f) => f.value !== undefined || f.check?.startsWith('count:'), { error: 'value is required unless check is count:…' });

export const FactsSchema = z.object({ items: z.array(FactSchema) }).strict();

export type Nav = z.infer<typeof NavSchema>;
export type Fact = z.infer<typeof FactSchema>;
export type Facts = z.infer<typeof FactsSchema>;
export type Footer = z.infer<typeof FooterSchema>;
export type Ctas = z.infer<typeof CtasSchema>;
export type Services = z.infer<typeof ServicesSchema>;
export type Clients = z.infer<typeof ClientsSchema>;
export type Strings = z.infer<typeof StringsSchema>;
