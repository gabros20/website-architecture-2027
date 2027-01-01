import { and, eq, gte, isNotNull, like, or } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { sendMail } from "../../server/mail.server.ts";
import { brand } from "../../lib/brand.ts";
import { formMails } from "../../words/form-mails.ts";
import { type Locale, localize } from "../../words/locales.ts";
import type { Job } from "../jobs/store.server.ts";
import { siteOf, sites } from "./sites.ts";
import { messages } from "./tables.server.ts";

/** Where our own messages go, and what may be spam from everywhere. */
function box() {
  const { FORM_TO, SITE_URL } = env();
  if (!FORM_TO && process.env.NODE_ENV === "production") throw new Error("FORM_TO is missing");
  return { to: FORM_TO ?? "you", inbox: (locale: Locale) => SITE_URL + localize("/inbox", locale) };
}
const nameOf = (source: string) => (Object.hasOwn(sites, source) ? new URL(sites[source]!.origin).host : brand);
const wordsIn = (locale: string) => formMails[locale as Locale] ?? formMails.en;

/** The mail about one message. An answer to it goes to the visitor. The visitor gets no copy: anybody could type a
 * stranger's address and write to them through us. */
export async function formMail({ id: key, data }: Job<{ id: string }>, db: Db) {
  const [message] = await db.select().from(messages).where(eq(messages.id, data.id));
  if (!message) return;
  const { form, fields, locale } = message;
  const text = Object.entries(fields).map(([name, value]) => `${name}: ${value}`);
  // Another site gets no address of an inbox, because only our staff can open it.
  const site = siteOf(form);
  const { to, link } = site ? { to: site.to, link: "" } : { to: box().to, link: box().inbox(locale as Locale) };
  const { subject, end } = wordsIn(locale).message(form.split(".").at(-1)!, nameOf(form.split(".")[0]!), link);
  if (fields.email) text.push(end);
  await sendMail({ to, subject, text: text.join("\n\n"), replyTo: fields.email, key });
}
formMail.again = true;

/** Once a day, when something landed on the shelf. It counts from the message that planned it, so a mail that goes out days
 * late says the same. */
export async function shelfMail({ id: key, data }: Job<{ source: string; locale: string; since: string }>, db: Db) {
  const { source, locale, since } = data;
  const { to, inbox } = box();
  const waiting = and(
    or(eq(messages.form, source), like(messages.form, `${source.replaceAll("_", "\\_")}.%`)),
    isNotNull(messages.shelf),
    gte(messages.createdAt, new Date(since)),
  );
  const count = await db.$count(messages, waiting);
  if (count > 0) await sendMail({ to, ...wordsIn(locale).shelf(count, nameOf(source), inbox(locale as Locale)), key });
}
shelfMail.again = true;
