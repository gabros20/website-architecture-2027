import { createHash } from "node:crypto";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { later } from "../jobs/store.server.ts";
import { allow } from "../limits/store.server.ts";
import { asStaff } from "../staff/store.server.ts";
import { suspicion } from "./form.ts";
import { siteOf, sourceOf } from "./sites.ts";
import { messages } from "./tables.server.ts";

const HOUR = 3600;
/** More than this in an hour, from one form or from one other site, are not mailed. They wait on the shelf, and an alarm says so. */
export const MOST = 60;
/** Days until a message is deleted, unless its site says something else. Your privacy notice has to say the same. */
const DAYS = { mailed: 365, shelf: 30 };
const mailed = (form: string) => siteOf(form)?.days ?? DAYS.mailed;
const stay = (days: number) => sql`now() + interval '1 day' * ${days}`;

export interface Message {
  form: string;
  fields: Record<string, string>;
  locale: string;
  trap?: string;
  /** It was sent from a page that isn't one of ours. */
  isElsewhere?: boolean;
}

/** Keeps a message, and plans the mail about it in the same transaction: there is never one without the other. */
export const receive = (db: Db, { form, fields, locale, trap = "", isElsewhere = false }: Message) =>
  db.transaction(async (tx) => {
    const day = new Date().toISOString().slice(0, 10);
    const once = createHash("sha256")
      .update(JSON.stringify([form, fields, day]))
      .digest("base64url");
    const source = sourceOf(form);
    const flood = !(await allow(tx, `form:${source}`, { most: MOST, seconds: HOUR }));
    const shelf = suspicion(fields, trap, isElsewhere) ?? (flood ? "flood" : null);
    const until = stay(shelf ? DAYS.shelf : mailed(form));
    const [message] = await tx
      .insert(messages)
      .values({ form, fields, locale, shelf, once, until })
      .onConflictDoNothing()
      .returning({ id: messages.id });
    if (!message) return;
    if (!shelf) {
      await later(tx, "formMail", { id: message.id });
      return;
    }

    // One mail a day about the shelf, however much lands there.
    if (await allow(tx, `shelf:${source}`, { most: 1, seconds: 24 * HOUR }))
      await later(tx, "shelfMail", { source, locale }, { at: new Date(Date.now() + 24 * HOUR * 1000) });
    if (flood && (await allow(tx, `flood:${source}`, { most: 1, seconds: HOUR })))
      await later(tx, "tell", {
        text: `More than ${MOST} messages in an hour from "${source}". The rest waits in /inbox.`,
      });
  });

/** The newest messages, or the shelf. Empty for everybody who isn't staff. */
export const inbox = (db: Db, staffId: string) =>
  db
    .select({
      id: messages.id,
      form: messages.form,
      fields: messages.fields,
      shelf: messages.shelf,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .where(asStaff(db, staffId))
    .orderBy(desc(messages.createdAt), desc(messages.id))
    .limit(200);

/** Takes a message from the shelf and mails it. False when it wasn't there. */
export const release = (db: Db, staffId: string, id: string) =>
  db.transaction(async (tx) => {
    const [message] = await tx
      .update(messages)
      .set({ shelf: null })
      .where(and(eq(messages.id, id), isNotNull(messages.shelf), asStaff(tx, staffId)))
      .returning({ form: messages.form });
    if (!message) return false;
    await tx
      .update(messages)
      .set({ until: stay(mailed(message.form)) })
      .where(eq(messages.id, id));
    await later(tx, "formMail", { id });
    return true;
  });

/** Somebody asked you to forget them. A mail that was planned doesn't go out any more. */
export async function remove(db: Db, staffId: string, id: string) {
  const gone = await db
    .delete(messages)
    .where(and(eq(messages.id, id), asStaff(db, staffId)))
    .returning({ id: messages.id });
  return gone.length === 1;
}
