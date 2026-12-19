import { z } from 'zod';
import { Id, Localized, RouteKey } from './common.ts';

const Link = z.object({ route: RouteKey, label: Localized }).strict();

export const NavSchema = z.object({ items: z.array(Link) }).strict();
export const FooterSchema = z.object({ note: Localized, links: z.array(Link) }).strict();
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

export type Nav = z.infer<typeof NavSchema>;
export type Footer = z.infer<typeof FooterSchema>;
export type Ctas = z.infer<typeof CtasSchema>;
export type Services = z.infer<typeof ServicesSchema>;
export type Clients = z.infer<typeof ClientsSchema>;
export type Strings = z.infer<typeof StringsSchema>;
