import type { Locale } from "../../words/locales.ts";

export interface Site {
  /** Where its pages are, such as "https://acme.example". A message from anywhere else waits on the shelf. */
  origin: string;
  /** Who gets its messages. An answer goes to the visitor. */
  to: string;
  /** The language of the mails about them. */
  locale: Locale;
  /** Days until its messages are deleted here. A year without it. Its privacy notice has to say the same. */
  days?: number;
}

/**
 * Other websites whose forms arrive here, such as static ones without a server. Each is a line, and its forms go to
 * /api/forms/<site>.<form>: "acme.contact". Its own pages say which fields a form has.
 */
export const sites: Record<string, Site> = {
  // acme: { origin: "https://acme.example", to: "hello@acme.example", locale: "en" },
};

/** "acme" for "acme.contact", and "contact" for a form of this app. What is limited is limited for all of its forms. */
export const sourceOf = (form: string) => form.split(".")[0]!;

/** The site that a form belongs to. Nothing for the forms of this app. */
export const siteOf = (form: string) =>
  /^[\w-]+\.[\w-]{1,40}$/.test(form) && Object.hasOwn(sites, sourceOf(form)) ? sites[sourceOf(form)] : undefined;
