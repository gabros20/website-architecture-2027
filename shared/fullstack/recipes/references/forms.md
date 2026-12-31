# Forms that anybody may send

A contact page, a booking request, a newsletter sign-up: a message from somebody without an account, that must not get lost. This brings the page `/contact`, the mail about each message, and `/inbox`, where staff read what came in.

- **The message is saved first, and its mail is planned in the same transaction.** When the mail service is down the visitor notices nothing, and the mail goes out later ([jobs.md](jobs.md)).
- **It works without scripts.** A plain HTML form with `action="/api/forms/contact"` is enough. The visitor comes back to the same page at `#sent` or `#unsent`.
- **Nothing is thrown away for looking like spam.** Filled traps, many links and floods wait on a shelf in `/inbox`, and one mail a day says so. Every rule is wrong sometimes, and nobody would notice.
- **The visitor gets no copy.** Anybody could type the address of a stranger and write to them through you.
- The mail goes to `FORM_TO` and an answer to it goes to the visitor. Neither comes from the browser.
- One visitor sends five messages in ten minutes, one form 60 in an hour. The numbers are in `answer.server.ts` and `store.server.ts`.
- Messages are deleted after a year, the shelf after 30 days, and staff can delete one at once. Say the same in your privacy notice.

## One app for the forms of many websites

A static website has nobody who could take a message. This app can do that for all of yours: each website is a line in `features/forms/sites.ts`, with its address, who gets its messages, in which language and for how many days they stay. Its forms have any fields you like:

```html
<form action="https://forms.example.com/api/forms/acme.contact" method="post">
  <input type="hidden" name="_back" value="/contact" />
  <p hidden><label>Leave this field empty <input name="website" tabindex="-1" autocomplete="off" /></label></p>
  <label>Your email <input name="email" type="email" required maxlength="200" /></label>
  <label>Your message <textarea name="message" required maxlength="5000"></textarea></label>
  <button>Send</button>
</form>
<p id="sent">Thank you, your message has arrived.</p>
<p id="unsent">That didn't work. Please try again in a few minutes.</p>
<style>
  #sent:not(:target), #unsent:not(:target) { display: none; }
</style>
```

- `_back` is the path of the page. Browsers tell another website only the domain. It never leads anywhere but to the website in `sites.ts`.
- **The name before the dot chooses who gets the mail.** Nothing that a browser sends can change that.
- A website with a content policy has to allow it: `form-action 'self' https://forms.example.com`. In the static templates that is `"csp": { "form-action": "https://forms.example.com" }` in the `hosting` part of `package.json`.
- With a script, send `Accept: application/json` and you get the problem as a code. Without the header the visitor comes back to `#sent` or `#unsent`.
- The owner of the website gets the mails and needs no account. `/inbox` shows the messages of all websites, so it is for your own staff only.
- Limits count for a website with all its forms, so a flood in one doesn't stop the others.
- **Let the browser send the form straight to this app.** When the server of the website passes it on, all its visitors look like one, and the sixth message in ten minutes is refused.

## What is in it

| | |
| --- | --- |
| Brings along | [jobs](jobs.md), [limits](limits.md), [staff](staff.md) |
| Pages | `/contact`, `/inbox` (signed in) |
| Addresses | `/api/forms/<name>` |
| Tables | `messages` |
| Settings | `FORM_TO` |
| To call from your code | `inbox`, `receive`, `release`, `remove` |
| Adds itself to | `server/jobs.ts`, `server/keep.ts` |
| Tests | `src/features/forms/forms.test.ts`, `tests/e2e/forms.spec.ts` |

## Where it stops

- It takes text. For files add [uploads.md](uploads.md).
- `/inbox` shows the last 200, without a search, a status or an answer. You answer from your mailbox.
- Another website is a line in a file, so adding one is a release.
- There is no puzzle against robots. When real spam gets through all of this, add a challenge that you host yourself, such as [ALTCHA](https://github.com/altcha-org/altcha): put its result into `suspicion`, so a wrong answer means the shelf and not a lost message.

## Build on it

- **Another form** is a line in `form.ts` and its fields on a page. Give it an `email` field, for the answer.
- **Into a CRM or a chat too:** a job of your own beside `formMail`, planned with `later` in the same transaction in `receive`. Then nothing gets lost when that service is down.
- **A newsletter** needs proof: [agreed.md](agreed.md).
- **A status or an answer in `/inbox`** is a column in `messages`, an `act` in `Move` and a button in `Inbox.tsx`.
- **Keep:** no mail to an address that somebody typed, and no address of a receiver from the browser.

## The code

```ts title="src/features/forms/form.ts"
import { z } from "../../lib/zod.ts";

const text = (most: number) => z.string().check(z.trim(), z.minLength(1, "empty"), z.maxLength(most, "tooLong"));

/**
 * The forms that anybody may send, each at /api/forms/<name>. A new one is a line here, and its fields on a page. Each
 * has an `email`, for the answer. What a visitor sends beyond these fields is not kept.
 */
export const forms = {
  contact: z.object({
    name: text(100),
    email: z.string().check(z.trim(), z.maxLength(200, "tooLong"), z.email("email")),
    message: text(5000),
  }),
};
export const isForm = (name: string): name is keyof typeof forms => Object.hasOwn(forms, name);

/** A form of another website, see sites.ts. Nobody here knows its fields, so any will do, up to 30 of them. */
export const anyForm = z
  .catchall(
    z.object({ email: z.optional(z.string().check(z.trim(), z.maxLength(200, "tooLong"), z.email("email"))) }),
    text(5000),
  )
  .check(
    z.refine((fields) => {
      const names = Object.keys(fields);
      return names.length > 0 && names.length <= 30 && names.every((name) => /^[\p{L}\p{N} _-]{1,50}$/u.test(name));
    }, "failed"),
  );

/** A field that people don't see. Programs fill it in, and so do some password managers: it is a hint, not a proof. */
export const TRAP = "website";
/** The path of the page with the form. Another website sends it along, because browsers keep it to themselves. */
export const BACK = "_back";

/** Why a message waits for somebody to look at it, or null. Nothing is thrown away: every rule is wrong sometimes. */
export function suspicion(fields: Record<string, string>, trap: string, isElsewhere: boolean) {
  const all = Object.values(fields).join("\n");
  if (trap) return "trap";
  if (isElsewhere) return "elsewhere";
  if (/<a\s|\[url|\[link/i.test(all) || (all.match(/https?:\/\//gi) ?? []).length > 3) return "links";
  if (/https?:|www\./i.test(fields.name ?? "")) return "links";
  return null;
}

/** What staff do with a message: mail it after all, or delete it. */
export const Move = z.object({ id: z.uuid(), to: z.enum(["mail", "nowhere"]) });
export type Move = z.infer<typeof Move>;
```

```ts title="src/features/forms/sites.ts"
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
```

```ts title="src/features/forms/tables.server.ts"
import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";

export const messages = pgTable(
  "messages",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** "contact", or "acme.contact" for a form of the site "acme". */
    form: text().notNull(),
    fields: jsonb().$type<Record<string, string>>().notNull(),
    /** The language of the page it came from. The mail about it is in the same one. */
    locale: text().notNull(),
    /** On the shelf, and why. Null: it went on by mail. */
    shelf: text({ enum: ["trap", "elsewhere", "links", "flood"] }),
    /** The same form with the same words on the same day. A second click doesn't make a second message. */
    once: text().notNull().unique(),
    createdAt: created,
    /** Then it is deleted. */
    until: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [index().on(t.createdAt), index().on(t.until)],
);
```

```ts title="src/features/forms/store.server.ts"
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
```

```ts title="src/features/forms/keep.server.ts"
import { messages } from "./tables.server.ts";

/** Each message says itself how long it stays, see store.server.ts. */
export const oldMessages = { column: messages.until, days: 0 };
```

```ts title="src/features/forms/jobs.server.ts"
import { and, eq, gt, isNotNull, like, or, sql } from "drizzle-orm";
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
export async function formMail({ id: key, data }: Job, db: Db) {
  const [message] = await db
    .select()
    .from(messages)
    .where(eq(messages.id, (data as { id: string }).id));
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

/** Once a day, when something landed on the shelf. */
export async function shelfMail({ id: key, data }: Job, db: Db) {
  const { source, locale } = data as { source: string; locale: Locale };
  const { to, inbox } = box();
  const waiting = and(
    or(eq(messages.form, source), like(messages.form, `${source.replaceAll("_", "\\_")}.%`)),
    isNotNull(messages.shelf),
    gt(messages.createdAt, sql`now() - interval '25 hours'`),
  );
  const count = await db.$count(messages, waiting);
  if (count > 0) await sendMail({ to, ...wordsIn(locale).shelf(count, nameOf(source), inbox(locale)), key });
}
shelfMail.again = true;
```

```ts title="src/lib/read-form.server.ts"
/** What a form has sent, or null when it is too big or not a form. A sender can lie about the length, so this counts. */
export async function readForm(request: Request, mostBytes = 64 * 1024) {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.length;
    if (size > mostBytes) return null;
    parts.push(part);
  }
  const headers = { "content-type": request.headers.get("content-type") ?? "" };
  const sent = await new Response(Buffer.concat(parts), { headers }).formData().catch(() => null);
  return (
    sent && Object.fromEntries([...sent].filter((field): field is [string, string] => typeof field[1] === "string"))
  );
}
```

```ts title="src/features/forms/answer.server.ts"
import type { Db } from "../../server/db.server.ts";
import { localeOf } from "../../words/locales.ts";
import { readForm } from "../../lib/read-form.server.ts";
import { z } from "../../lib/zod.ts";
import { allow, visitorOf } from "../limits/store.server.ts";
import { anyForm, BACK, forms, isForm, TRAP } from "./form.ts";
import { type Site, siteOf, sourceOf } from "./sites.ts";
import { receive } from "./store.server.ts";

/** The page with the form. Only its path is used, and it begins with one slash, so this never leads to another site. */
const pageOf = (request: Request, back: string | undefined) =>
  `/${URL.parse(back ?? request.headers.get("referer") ?? "", "http://here")?.pathname.replace(/^\/+/, "") ?? ""}`;

/** Whether a page sent it that isn't one of this form. The browser says so, and a program can say anything. */
function isElsewhere(request: Request, site: Site | undefined) {
  if (!site) return /^(cross|same)-site$/.test(request.headers.get("sec-fetch-site") ?? "");
  const origin = request.headers.get("origin") ?? "null";
  return origin !== "null" && origin !== site.origin;
}

/** What a visitor filled in. Fields of ours and empty ones of another site don't count. */
const filled = (sent: Record<string, string>) =>
  Object.fromEntries(Object.entries(sent).filter(([name, value]) => name !== TRAP && name !== BACK && value.trim()));

/**
 * Takes a form from anybody. With "Accept: application/json" the answer is a problem code, or null. A plain HTML form
 * works too, without any script: the visitor goes back to their page, to #sent or #unsent. A form of another website
 * comes straight from the browser of its visitor, never through its server: otherwise all of them would share one limit.
 */
export async function answerForm(request: Request, name: string, { db, wake }: { db: Db; wake: () => void }) {
  const site = siteOf(name);
  if (!site && !isForm(name)) return new Response(null, { status: 404 });
  let page = pageOf(request, undefined);
  const say = (status: number, problem: string | null, wrong?: object) =>
    request.headers.get("accept")?.includes("application/json")
      ? Response.json({ problem, wrong }, { status, headers: site && { "access-control-allow-origin": site.origin } })
      : new Response(null, {
          status: 303,
          headers: { location: `${site?.origin ?? ""}${page}#${problem ? "unsent" : "sent"}` },
        });
  try {
    const sent = await readForm(request);
    if (!sent) return say(413, "tooLong");
    if (site) page = pageOf(request, sent[BACK]);
    const checked = isForm(name) ? forms[name].safeParse(sent) : anyForm.safeParse(filled(sent));
    if (!checked.success) return say(422, "failed", z.flattenError(checked.error).fieldErrors);
    const visitor = visitorOf(request);
    if (visitor && !(await allow(db, `form:${sourceOf(name)}:${visitor}`, { most: 5, seconds: 600 })))
      return say(429, "tooMany");
    const fields = checked.data as Record<string, string>;
    const locale = site?.locale ?? localeOf(page);
    await receive(db, { form: name, fields, locale, trap: sent[TRAP] ?? "", isElsewhere: isElsewhere(request, site) });
    wake();
    return say(200, null);
  } catch (error) {
    console.error(error);
    return say(500, "internal");
  }
}
```

```tsx title="src/features/forms/ContactForm.tsx"
"use client";

import { type SubmitEvent, useState } from "react";
import { Field } from "../../lib/Field.tsx";
import { Progress } from "../../lib/Progress.tsx";
import { z } from "../../lib/zod.ts";
import { useProblem } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { forms, TRAP } from "./form.ts";

type Answer = { problem: string | null; wrong?: Partial<Record<string, string[]>> };

const send = async (body: URLSearchParams): Promise<Answer> => {
  const answer = await fetch("/api/forms/contact", { method: "POST", headers: { accept: "application/json" }, body });
  return (await answer.json()) as Answer;
};

const limit = (name: "name" | "email" | "message", most: number) => ({ name, maxLength: most, required: true });

/** Works without scripts too: then the browser sends it, and comes back to #sent or #unsent on this page. */
export function ContactForm({ t }: { t: Words["forms"]["contact"] }) {
  const say = useProblem();
  const [wrong, setWrong] = useState<Answer["wrong"]>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [state, setState] = useState<"open" | "sending" | "sent">("open");

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = [...new FormData(form)].filter((field): field is [string, string] => typeof field[1] === "string");
    const checked = forms.contact.safeParse(Object.fromEntries(fields));
    const problems: Answer["wrong"] = checked.success ? {} : z.flattenError(checked.error).fieldErrors;
    setWrong(problems);
    setFailed(null);
    if (!checked.success) {
      form.querySelector<HTMLElement>(`[name=${Object.keys(problems)[0]}]`)?.focus();
      return;
    }
    setState("sending");
    // What somebody wrote stays in the form until we have it.
    const answer = await send(new URLSearchParams(fields)).catch((): Answer => ({ problem: "offline" }));
    setWrong(answer.wrong ?? {});
    setFailed(answer.problem);
    setState(answer.problem ? "open" : "sent");
  }

  if (state === "sent")
    return (
      <p className="notice success" role="status">
        {t.sent}
      </p>
    );
  const error = (name: string) => wrong?.[name] && say(wrong[name][0]!);
  return (
    <form
      className="card stack"
      method="post"
      action="/api/forms/contact"
      // The browser checks only while there is no script: its messages are in its own language.
      onSubmit={(event) => void submit(event)}
      ref={(form) => form?.setAttribute("novalidate", "")}
    >
      {state === "sending" && <Progress />}
      <p className="notice success came-back" id="sent">
        {t.sent}
      </p>
      <p className="notice danger came-back" id="unsent">
        {t.unsent}
      </p>
      <Field label={t.name} wrong={error("name")}>
        {(props) => <input className="input" autoComplete="name" {...limit("name", 100)} {...props} />}
      </Field>
      <Field label={t.email} wrong={error("email")}>
        {(props) => <input className="input" type="email" autoComplete="email" {...limit("email", 200)} {...props} />}
      </Field>
      <Field label={t.message} wrong={error("message")}>
        {(props) => <textarea className="input" rows={6} {...limit("message", 5000)} {...props} />}
      </Field>
      <label className="trap" aria-hidden="true">
        {t.trap}
        <input name={TRAP} tabIndex={-1} autoComplete="off" />
      </label>
      {failed && (
        <p className="notice danger" role="alert">
          {say(failed)}
        </p>
      )}
      <div className="cluster">
        <button className="button main" disabled={state === "sending"}>
          {t.send}
        </button>
      </div>
    </form>
  );
}
```

```tsx title="src/features/forms/Inbox.tsx"
"use client";

import { useState } from "react";
import { Progress } from "../../lib/Progress.tsx";
import { useLanguage, useProblem } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { useAct } from "./useAct.ts";

interface Row {
  id: string;
  form: string;
  fields: Record<string, string>;
  shelf: "trap" | "elsewhere" | "links" | "flood" | null;
  createdAt: Date;
}

/** What visitors sent. What may be spam comes first, because nobody got a mail about it. */
export function Inbox({ rows, t }: { rows: Row[]; t: Words["forms"]["inbox"] }) {
  const { locale } = useLanguage();
  const say = useProblem();
  const act = useAct();
  const [busy, setBusy] = useState(false);
  /** The message whose "Delete" was clicked once. */
  const [sure, setSure] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  async function move(id: string, to: "mail" | "nowhere") {
    setBusy(true);
    setFailed(await act({ id, to }));
    setBusy(false);
  }
  // In UTC, so the server and the browser write the same.
  const time = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  const list = (some: Row[]) =>
    some.map(({ id, form, fields: { name, email, ...rest }, shelf, createdAt }) => (
      <article className="card stack message" key={id}>
        <h3>{name ?? form}</h3>
        <p className="cluster muted">
          {form.includes(".") && <span className="badge">{form}</span>}
          {email && <a href={`mailto:${email}`}>{email}</a>}
          <time dateTime={createdAt.toISOString()}>{time.format(createdAt)} UTC</time>
          {shelf && <span className="badge warning">{t[shelf]}</span>}
        </p>
        {Object.entries(rest).map(([field, value], _, all) => (
          <p key={field}>
            {all.length > 1 && <span className="muted">{field}: </span>}
            {value}
          </p>
        ))}
        <div className="cluster">
          {shelf && (
            <button className="button" disabled={busy} onClick={() => void move(id, "mail")}>
              {t.release}
            </button>
          )}
          <button
            className="button"
            disabled={busy}
            onClick={() => (sure === id ? void move(id, "nowhere") : setSure(id))}
          >
            {sure === id ? t.sure : t.remove}
          </button>
        </div>
      </article>
    ));
  const shelf = rows.filter((row) => row.shelf);
  const arrived = rows.filter((row) => !row.shelf);
  return (
    <>
      {busy && <Progress />}
      {failed && (
        <p className="notice danger" role="alert">
          {say(failed)}
        </p>
      )}
      {rows.length === 0 && <p className="empty">{t.none}</p>}
      {shelf.length > 0 && (
        <section className="stack">
          <h2>{t.shelf}</h2>
          <p className="muted">{t.shelfText}</p>
          {list(shelf)}
        </section>
      )}
      {arrived.length > 0 && (
        <section className="stack">
          <h2>{t.arrived}</h2>
          {list(arrived)}
        </section>
      )}
    </>
  );
}
```

```css title="src/styles/open-form.css"
/* For forms that anybody may send. */
/* A form that was sent without a script comes back to #sent or #unsent. */
.came-back:not(:target) {
  display: none;
}
/* Not display: none, because programs that fill in forms look for that. */
.trap {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
```

```css title="src/features/forms/forms.css"
.message p {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
```

```ts title="src/features/forms/functions.ts" only="tanstack"
import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { Expected } from "../../lib/expected.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { wake } from "../jobs/wake.server.ts";
import { isStaff } from "../staff/store.server.ts";
import { Move } from "./form.ts";
import { inbox, release, remove } from "./store.server.ts";

export const readInbox = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const db = await getDb();
    if (!(await isStaff(db, context.user.id))) throw notFound();
    return inbox(db, context.user.id);
  });

export const moveMessage = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Move)
  .handler(async ({ data, context }) => {
    const move = data.to === "mail" ? release : remove;
    if (!(await move(await getDb(), context.user.id, data.id))) throw new Expected("failed");
    wake();
  });
```

```ts title="src/features/forms/useAct.ts" only="tanstack"
import { useRouter } from "@tanstack/react-router";
import type { Move } from "./form.ts";
import { moveMessage } from "./functions.ts";

/** Does something with a message, brings the page up to date, and gives the code of the problem or null. */
export function useAct() {
  const router = useRouter();
  return async (data: Move) => {
    try {
      await moveMessage({ data });
      await router.invalidate();
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "failed";
    }
  };
}
```

```tsx title="src/routes/contact.tsx"
import { createFileRoute } from "@tanstack/react-router";
import { ContactForm } from "../features/forms/ContactForm.tsx";
import { seo } from "../lib/seo.ts";
import { useWords } from "../words/index.ts";

export const Route = createFileRoute("/contact")({
  head: ({ matches, match }) => {
    const { title, description } = match.context.words.forms.contact;
    return seo({ matches, match, path: "/contact", title, description });
  },
  component: Contact,
});

function Contact() {
  const t = useWords().forms.contact;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <p className="muted lead">{t.lead}</p>
      <ContactForm t={t} />
    </div>
  );
}
```

```tsx title="src/routes/_signed-in/inbox.tsx"
import { createFileRoute } from "@tanstack/react-router";
import { readInbox } from "../../features/forms/functions.ts";
import { Inbox } from "../../features/forms/Inbox.tsx";
import { titled } from "../../lib/seo.ts";

/** Only for staff. For everybody else there is no such page. */
export const Route = createFileRoute("/_signed-in/inbox")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.forms.inbox.title) }] }),
  loader: () => readInbox(),
  component: Messages,
});

function Messages() {
  const t = Route.useRouteContext().words.forms.inbox;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <Inbox rows={Route.useLoaderData()} t={t} />
    </div>
  );
}
```

```ts title="src/routes/api/forms/$name.ts"
import { createFileRoute } from "@tanstack/react-router";
import { answerForm } from "../../../features/forms/answer.server.ts";
import { wake } from "../../../features/jobs/wake.server.ts";
import { getDb } from "../../../server/db.server.ts";

/** Takes what visitors send, see features/forms/form.ts. */
export const Route = createFileRoute("/api/forms/$name")({
  server: {
    handlers: {
      POST: async ({ request, params }) => answerForm(request, params.name, { db: await getDb(), wake }),
    },
  },
});
```

```ts title="src/features/forms/actions.ts" only="nextjs"
"use server";

import { Expected } from "../../lib/expected.ts";
import { getDb } from "../../server/db.server.ts";
import { change } from "../account/change.server.ts";
import { wake } from "../jobs/wake.server.ts";
import { Move } from "./form.ts";
import { release, remove } from "./store.server.ts";

export const moveMessage = change(Move, async ({ id, to }, user) => {
  const move = to === "mail" ? release : remove;
  if (!(await move(await getDb(), user.id, id))) throw new Expected("failed");
  wake();
});
```

```ts title="src/features/forms/useAct.ts" only="nextjs"
import { lost } from "../../lib/lost.ts";
import { moveMessage } from "./actions.ts";
import type { Move } from "./form.ts";

const act = (move: Move) => moveMessage(move).catch(lost);

/** Does something with a message, brings the page up to date, and gives the code of the problem or null. */
export const useAct = () => act;
```

```tsx title="src/app/[lang]/contact/page.tsx"
import { ContactForm } from "../../../features/forms/ContactForm.tsx";
import { seo } from "../../../lib/seo.ts";
import { getWords } from "../../../words/index.ts";

export async function generateMetadata() {
  const { title, description } = (await getWords()).forms.contact;
  return seo({ path: "/contact", title, description });
}

export default async function Contact() {
  const t = (await getWords()).forms.contact;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <p className="muted lead">{t.lead}</p>
      <ContactForm t={t} />
    </div>
  );
}
```

```tsx title="src/app/[lang]/inbox/page.tsx"
import { notFound } from "next/navigation";
import { visitor } from "../../../features/account/page.server.ts";
import { Inbox } from "../../../features/forms/Inbox.tsx";
import { inbox } from "../../../features/forms/store.server.ts";
import { isStaff } from "../../../features/staff/store.server.ts";
import { unlisted } from "../../../lib/seo.ts";
import { getDb } from "../../../server/db.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).forms.inbox.title);

/** Only for staff. For everybody else there is no such page. */
export default async function Messages() {
  const [user, words, db] = await Promise.all([visitor("/inbox"), getWords(), getDb()]);
  if (!(await isStaff(db, user.id))) notFound();
  const t = words.forms.inbox;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <Inbox rows={await inbox(db, user.id)} t={t} />
    </div>
  );
}
```

```ts title="src/app/api/forms/[name]/route.ts"
import { answerForm } from "../../../../features/forms/answer.server.ts";
import { wake } from "../../../../features/jobs/wake.server.ts";
import { getDb } from "../../../../server/db.server.ts";

/** Takes what visitors send, see features/forms/form.ts. */
export async function POST(request: Request, { params }: { params: Promise<{ name: string }> }) {
  return answerForm(request, (await params).name, { db: await getDb(), wake });
}
```

```ts title="src/words/forms.en.ts"
// The contact page, and the inbox where staff read what came in.
export const forms = {
  contact: {
    title: "Write to us",
    description: "Ask us anything. We answer by email.",
    lead: "Ask us anything. We answer by email.",
    name: "Your name",
    email: "Your email",
    message: "Your message",
    trap: "Leave this field empty",
    send: "Send the message",
    sent: "Your message has arrived. We'll write back by email.",
    unsent: "Your message didn't get through. Check the fields and send it again in a few minutes.",
  },
  inbox: {
    title: "Messages",
    none: "Nobody has written yet.",
    shelf: "May be spam",
    shelfText: "These were not mailed to you. After 30 days they are deleted.",
    arrived: "Arrived",
    release: "It's a real message",
    remove: "Delete",
    sure: "Delete for good?",
    trap: "a hidden field was filled in",
    elsewhere: "sent from another website",
    links: "many links",
    flood: "too many messages in one hour",
  },
};

export const formProblems = {
  empty: "Fill this in.",
  tooLong: "This is too long.",
};
```

```ts title="src/words/forms.hu.ts"
// A kapcsolatoldal, és a beérkezett üzenetek a munkatársaknak.
export const forms = {
  contact: {
    title: "Írj nekünk",
    description: "Kérdezz bátran, e-mailben válaszolunk.",
    lead: "Kérdezz bátran, e-mailben válaszolunk.",
    name: "Neved",
    email: "E-mail-címed",
    message: "Üzeneted",
    trap: "Ezt a mezőt hagyd üresen",
    send: "Üzenet küldése",
    sent: "Megkaptuk az üzenetedet. E-mailben válaszolunk.",
    unsent: "Az üzeneted nem ért ide. Nézd át a mezőket, és pár perc múlva küldd el újra.",
  },
  inbox: {
    title: "Üzenetek",
    none: "Még senki sem írt.",
    shelf: "Lehet, hogy spam",
    shelfText: "Ezeket nem küldtük el neked e-mailben. 30 nap után törlődnek.",
    arrived: "Beérkezett",
    release: "Ez valódi üzenet",
    remove: "Törlés",
    sure: "Végleg törlöd?",
    trap: "egy rejtett mező ki volt töltve",
    elsewhere: "másik weboldalról küldték",
    links: "sok link van benne",
    flood: "túl sok üzenet jött egy órán belül",
  },
};

export const formProblems = {
  empty: "Ezt töltsd ki.",
  tooLong: "Ez túl hosszú.",
};
```

```ts title="src/words/form-mails.ts"
// What you get when a visitor sends a form. Nothing a visitor wrote is in the subject. `site` is the name of the website.

export const formMails = {
  en: {
    message: (form: string, site: string, link: string) => ({
      subject: `New message at ${site} (${form})`,
      end: `--\nAnswer this mail to write back.${link && ` All messages: ${link}`}`,
    }),
    shelf: (count: number, site: string, link: string) => ({
      subject: `Messages that may be spam at ${site}: ${count}`,
      text: `They were not mailed to you. Have a look whether a real one is among them. After 30 days they are deleted.\n\n${link}`,
    }),
  },
  // hungarian:start
  hu: {
    message: (form: string, site: string, link: string) => ({
      subject: `Új üzenet érkezett: ${site} (${form})`,
      end: `--\nHa erre a levélre válaszolsz, a feladónak írsz.${link && ` Az összes üzenet: ${link}`}`,
    }),
    shelf: (count: number, site: string, link: string) => ({
      subject: `Spamgyanús üzenetek: ${site} (${count})`,
      text: `Ezeket nem küldtük el neked. Nézd át őket, hátha van köztük valódi. 30 nap után törlődnek.\n\n${link}`,
    }),
  },
  // hungarian:end
};
```

```ts into="src/words/en.ts" after='import { account, links, signIn } from "./account.en.ts";'
import { formProblems, forms } from "./forms.en.ts";
```

```ts into="src/words/en.ts" after="  account,"
  forms,
```

```ts into="src/words/en.ts" after="  problems: {"
    ...formProblems,
```

```ts into="src/words/hu.ts" after='import { account, links, signIn } from "./account.hu.ts";'
import { formProblems, forms } from "./forms.hu.ts";
```

```ts into="src/words/hu.ts" after="  account,"
  forms,
```

```ts into="src/words/hu.ts" after="  problems: {"
    ...formProblems,
```

```ts into="src/start.ts" only="tanstack" before='  const from = request.headers.get("sec-fetch-site");'
  // Forms never look at who is signed in, and some come from other websites: see features/forms/sites.ts.
  if (new URL(request.url).pathname.startsWith("/api/forms/")) return next();
```

```ts into="src/proxy.ts" only="nextjs" before="  // A form on another site can't change anything here."
  // Forms never look at who is signed in, and some come from other websites: see features/forms/sites.ts.
  if (request.nextUrl.pathname.startsWith("/api/forms/")) return NextResponse.next();
```

```css into="src/styles/index.css" after='@import "./site.css";'
@import "../features/forms/forms.css";
```

```css into="src/styles/index.css" after='@import "./site.css";'
@import "./open-form.css";
```

```ts into="src/routes/sitemap[.]xml.ts" only="tanstack" after='sitemap(["/"'
, "/contact"
```

```ts into="src/app/sitemap.ts" only="nextjs" after='const pages = ["/"'
, "/contact"
```

```json into="package.json"
{
  "config": {
    "pages": ["/contact", "/hu/contact"],
    "preview": { "FORM_TO": "inbox@example.com" }
  }
}
```

```sh into=".env.example"
# Where the messages of the contact form go. An answer to such a mail goes to the visitor.
FORM_TO=
```

```ts title="src/features/forms/forms.test.ts"
import { afterAll, beforeAll, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import * as mails from "../../server/mail.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import * as work from "../../server/jobs.ts";
import { user } from "../account/tables.server.ts";
import { forget } from "../jobs/http.server.ts";
import { runJobs } from "../jobs/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";
import { limits } from "../limits/tables.server.ts";
import { staff } from "../staff/tables.server.ts";
import { answerForm } from "./answer.server.ts";
import { BACK, TRAP } from "./form.ts";
import { oldMessages } from "./keep.server.ts";
import { sites } from "./sites.ts";
import { inbox, MOST, receive, release, remove } from "./store.server.ts";
import { messages } from "./tables.server.ts";

let db: Db;
const send = spyOn(mails, "sendMail").mockImplementation(() => Promise.resolve());
const quiet = spyOn(console, "error").mockImplementation(() => {});
beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values(["ada", "eve"].map((id) => ({ id, name: id, email: `${id}@example.com` })));
  await db.insert(staff).values({ id: "ada" });
});
beforeEach(async () => {
  for (const table of [messages, jobs, limits]) await db.delete(table);
  send.mockClear();
});
afterAll(() => {
  delete sites.acme;
  send.mockRestore();
  quiet.mockRestore();
});

const hello = { name: "Ben", email: "ben@example.com", message: "Do you ship to Graz?" };
const wake = mock(() => {});
let visitors = 0;
/** A browser that sends the form. Each call is another visitor, unless `ip` says who it is. */
function post(fields: Record<string, string>, { ip = `10.0.0.${++visitors}`, json = true, page = "/contact" } = {}) {
  const headers = {
    "x-forwarded-for": ip,
    referer: `https://site.example${page}`,
    accept: json ? "application/json" : "text/html",
  };
  const request = new Request("https://site.example/api/forms/contact", {
    method: "POST",
    headers,
    body: new URLSearchParams(fields),
  });
  return answerForm(request, "contact", { db, wake });
}

test("a message is kept, and one mail goes out that can be answered", async () => {
  expect(await (await post(hello)).json()).toEqual({ problem: null });
  expect(wake).toHaveBeenCalled();
  await runJobs(db, work);
  expect(send).toHaveBeenCalledTimes(1);
  const [mail] = send.mock.calls[0]!;
  expect(mail).toMatchObject({ replyTo: "ben@example.com" });
  expect(mail.text).toContain("Do you ship to Graz?");
  expect(mail.subject).not.toContain("Ben");
  expect(await db.select().from(messages)).toMatchObject([{ fields: hello, shelf: null }]);
});

test("a second click is the same message", async () => {
  await Promise.all([post(hello), post(hello), post(hello)]);
  expect(await db.$count(messages)).toBe(1);
  expect(await db.$count(jobs)).toBe(1);
});

test("without a script the visitor goes back to their page, and never to another site", async () => {
  const evil = "//evil.example/x";
  const answers = [
    await post(hello, { json: false }),
    await post({ ...hello, email: "ben" }, { json: false }),
    await post({ ...hello, message: "Evil" }, { json: false, page: evil }),
  ];
  expect(answers.map(({ headers }) => headers.get("location"))).toEqual([
    "/contact#sent",
    "/contact#unsent",
    "/evil.example/x#sent",
  ]);
});

test("a wrong field is named, and nothing is kept", async () => {
  const answer = await post({ name: " ", email: "ben", message: "x".repeat(5001) });
  expect(answer.status).toBe(422);
  expect(await answer.json()).toEqual({
    problem: "failed",
    wrong: { name: ["empty"], email: ["email"], message: ["tooLong"] },
  });
  expect((await post({ ...hello, message: "x".repeat(70_000) })).status).toBe(413);
  expect((await answerForm(new Request("https://site.example"), "toString", { db, wake })).status).toBe(404);
  expect(await db.$count(messages)).toBe(0);
});

test("one visitor writes five messages in ten minutes, and others still can", async () => {
  const answers = [];
  for (let i = 0; i < 6; i++) answers.push((await post({ ...hello, message: `No. ${i}` }, { ip: "10.9.9.9" })).status);
  expect(answers).toEqual([200, 200, 200, 200, 200, 429]);
  expect((await post(hello)).status).toBe(200);
});

test("what looks like spam waits on the shelf, and one mail a day says so", async () => {
  await post({ ...hello, [TRAP]: "https://pills.example" });
  await post({ ...hello, message: 'Buy <a href="https://pills.example">pills</a>' });
  await post({ ...hello, name: "www.pills.example" });
  expect((await inbox(db, "ada")).map((one) => one.shelf)).toEqual(["links", "links", "trap"]);
  await runJobs(db, work);
  expect(send).not.toHaveBeenCalled();
  await db.update(jobs).set({ runAt: sql`now()` });
  await runJobs(db, work);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]![0].subject).toContain("3");
});

test("a flood goes to the shelf, and the alarm rings once", async () => {
  await db.insert(limits).values({ key: "form:contact", count: MOST, until: sql`now() + interval '1 hour'` });
  await post({ ...hello, message: "One" });
  await post({ ...hello, message: "Two" });
  const planned = await db.select().from(jobs);
  expect(planned.map((job) => job.kind).toSorted()).toEqual(["shelfMail", "tell"]);
  expect((await inbox(db, "ada")).map((one) => one.shelf)).toEqual(["flood", "flood"]);
});

test("only staff read, release and delete", async () => {
  await receive(db, { form: "contact", fields: hello, locale: "en", trap: "x" });
  const [message] = await inbox(db, "ada");
  expect(await inbox(db, "eve")).toEqual([]);
  expect(await release(db, "eve", message!.id)).toBe(false);
  expect(await remove(db, "eve", message!.id)).toBe(false);
  expect(await release(db, "ada", message!.id)).toBe(true);
  expect(await release(db, "ada", message!.id)).toBe(false);
  // Deleted before its mail went out: then none goes out.
  expect(await remove(db, "ada", message!.id)).toBe(true);
  await runJobs(db, work);
  expect(send).not.toHaveBeenCalled();
});

test("a message goes when its time is over", async () => {
  await receive(db, { form: "contact", fields: hello, locale: "en" });
  await receive(db, { form: "contact", fields: { ...hello, message: "Old" }, locale: "en" });
  await db
    .update(messages)
    .set({ until: sql`now() - interval '1 minute'` })
    .where(sql`${messages.fields} ->> 'message' = 'Old'`);
  await forget(db, { oldMessages });
  expect(await db.select().from(messages)).toMatchObject([{ fields: hello }]);
});

test("a mail service that is down changes nothing for the visitor, and the mail goes out later", async () => {
  send.mockImplementationOnce(() => Promise.reject(new Error("The mail service answered 503")));
  expect((await post(hello)).status).toBe(200);
  await runJobs(db, work);
  await db.update(jobs).set({ runAt: sql`now()` });
  await runJobs(db, work);
  expect(send).toHaveBeenCalledTimes(2);
  // Both tries carry the same key, so the service sends one mail even when only its answer was lost.
  expect(send.mock.calls[0]![0].key).toBe(send.mock.calls[1]![0].key);
  expect(await db.$count(jobs)).toBe(0);
});

/** Another website, whose pages have the form. */
const acme = "https://acme.example";
sites.acme = { origin: acme, to: "owner@acme.example", locale: "en" };
function fromSite(fields: Record<string, string>, { form = "acme.order", json = false, origin = acme } = {}) {
  const headers = {
    "x-forwarded-for": `10.1.0.${++visitors}`,
    origin,
    referer: `${acme}/`,
    "sec-fetch-site": "cross-site",
    accept: json ? "application/json" : "text/html",
  };
  const body = new URLSearchParams(fields);
  const request = new Request(`https://forms.example/api/forms/${form}`, { method: "POST", headers, body });
  return answerForm(request, form, { db, wake });
}

test("a form of another website goes to its owner, and the visitor back to their page there", async () => {
  const order = { Név: "Ben", email: "ben@example.com", "How many": "12" };
  const answer = await fromSite({ ...order, Phone: "", [BACK]: "/order" });
  expect([answer.status, answer.headers.get("location")]).toEqual([303, `${acme}/order#sent`]);
  expect(await db.select().from(messages)).toMatchObject([{ form: "acme.order", fields: order, shelf: null }]);
  await runJobs(db, work);
  const [mail] = send.mock.calls[0]!;
  expect(mail).toMatchObject({ to: "owner@acme.example", replyTo: "ben@example.com" });
  expect(mail.subject).toContain("acme.example (order)");
  expect(mail.text).toContain("How many: 12");
  // Its owner has no account here.
  expect(mail.text).not.toContain("/inbox");
});

test("the way back never leads away from that website", async () => {
  for (const back of ["//evil.example/x", "https://evil.example/x", "/\\evil.example/x", "x:.evil.example/"]) {
    const { headers } = await fromSite({ message: back, [BACK]: back });
    expect(new URL(headers.get("location")!).origin).toBe(acme);
  }
});

test("a script there may read the answer, and nobody else's", async () => {
  const answer = await fromSite({ email: "ben" }, { json: true });
  expect(answer.headers.get("access-control-allow-origin")).toBe(acme);
  expect(await answer.json()).toEqual({ problem: "failed", wrong: { email: ["email"] } });
  expect((await post(hello)).headers.has("access-control-allow-origin")).toBe(false);
});

test("a page elsewhere that uses the form fills the shelf, and a site that nobody knows gets nothing", async () => {
  await fromSite({ message: "Hello" }, { origin: "https://copy.example" });
  expect((await inbox(db, "ada")).map((one) => one.shelf)).toEqual(["elsewhere"]);
  for (const form of ["other.contact", "acme.", "acme", "acme.a.b", "constructor.x"])
    expect((await fromSite({ message: "Hello" }, { form })).status).toBe(404);
  const many = Object.fromEntries(Array.from({ length: 31 }, (_, i) => [`f${i}`, "x"]));
  const statuses = [];
  for (const fields of [{}, { "<b>": "x" }, many]) statuses.push((await fromSite(fields, { json: true })).status);
  expect(statuses).toEqual([422, 422, 422]);
});

test("messages stay as long as their website says, also when they come from the shelf", async () => {
  sites.acme = { ...sites.acme!, days: 7 };
  const days = async () => {
    const [row] = await db
      .select({ days: sql<number>`round(extract(epoch from ${messages.until} - now()) / 86400)::int` })
      .from(messages);
    return row!.days;
  };
  await fromSite({ message: "Hello", [TRAP]: "x" });
  expect(await days()).toBe(30);
  const [message] = await inbox(db, "ada");
  await release(db, "ada", message!.id);
  expect(await days()).toBe(7);
  await db.delete(messages);
  await fromSite({ message: "Another" });
  expect(await days()).toBe(7);
});

test("a site can't get more mails by making up names of forms", async () => {
  await db.insert(limits).values({ key: "form:acme", count: MOST, until: sql`now() + interval '1 hour'` });
  for (const form of ["acme.one", "acme.two"]) await fromSite({ message: form }, { form });
  expect((await inbox(db, "ada")).map((one) => one.shelf)).toEqual(["flood", "flood"]);
  expect((await db.select().from(jobs)).map((job) => job.kind).toSorted()).toEqual(["shelfMail", "tell"]);
  await db.update(jobs).set({ runAt: sql`now()` });
  await runJobs(db, { ...work, tell: () => Promise.resolve() });
  // To whoever runs this. Only they can open the shelf.
  expect(send.mock.calls[0]![0].subject).toContain("acme.example: 2");
});
```

```ts title="tests/e2e/forms.spec.ts"
import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { alert, open, register, signIn, test } from "./person.ts";
import { boss } from "./staff.ts";

const site = () => test.info().project.use.baseURL!;

/** What was mailed to FORM_TO, from all tests together. */
async function mailed(page: Page) {
  const box = new URL("/inbox@example.com", site());
  box.hostname = "127.0.0.1"; // as in person.ts
  box.port = String(Number(box.port) + 10);
  // On a busy computer one question can stay without an answer. No answer twice is an error, never "no mail".
  const ask = () => page.request.get(box.href, { timeout: 1000 });
  return ((await (await ask().catch(ask)).json()) as string[]).join("\n");
}

async function write(page: Page, { name, email }: { name: string; email: string }, message: string) {
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Your email").fill(email);
  await page.getByLabel("Your message").fill(message);
  await page.getByRole("button", { name: "Send the message" }).click();
}

test("a visitor writes, sees what is wrong, and the mail arrives", async ({ page, person }) => {
  const message = `Do you ship to Graz? ${crypto.randomUUID()}`;
  await open(page, "/contact");
  await write(page, { ...person, email: "ada" }, message);
  await expect(page.getByText("This address looks incomplete.")).toBeVisible();
  await expect(page.getByLabel("Your email")).toBeFocused();
  await page.getByLabel("Your email").fill(person.email);
  await page.getByRole("button", { name: "Send the message" }).click();
  await expect(page.getByRole("status")).toContainText("Your message has arrived.");
  await expect.poll(() => mailed(page)).toContain(message);
});

test("without a connection the text stays in the form", async ({ page, person }) => {
  await open(page, "/contact");
  await page.route("**/api/forms/contact", (route) => route.abort());
  await write(page, person, "Hello");
  await expect(alert(page)).toContainText("There's no connection.");
  await expect(page.getByLabel("Your message")).toHaveValue("Hello");
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("the form works too, also in the second language", async ({ page, person }) => {
    const message = `No script. ${crypto.randomUUID()}`;
    await page.goto("/contact");
    await expect(page.getByText("Your message has arrived.")).toBeHidden();
    await write(page, person, message);
    await expect(page).toHaveURL("/contact#sent");
    await expect(page.getByText("Your message has arrived.")).toBeVisible();
    await expect.poll(() => mailed(page)).toContain(message);
  });
});

test("staff find a message that looked like spam, and mail it on", async ({ page, person }) => {
  test.slow();
  const message = `Real, with a filled trap. ${crypto.randomUUID()}`;
  await page.request.post("/api/forms/contact", {
    form: { name: person.name, email: person.email, message, website: "x" },
    headers: { accept: "application/json" },
  });
  await open(page, "/sign-in?next=/inbox");
  await signIn(page, boss);
  await expect(page.getByRole("heading", { name: "Messages", level: 1 })).toBeVisible();
  const card = page.getByRole("article").filter({ hasText: message });
  await expect(card).toContainText("a hidden field was filled in");
  expect(await mailed(page)).not.toContain(message);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.waitForLoadState("networkidle");
  await card.getByRole("button", { name: "It's a real message" }).click();
  await expect(card).not.toContainText("a hidden field was filled in");
  await expect.poll(() => mailed(page)).toContain(message);
  await card.getByRole("button", { name: "Delete" }).click();
  await card.getByRole("button", { name: "Delete for good?" }).click();
  await expect(card).toHaveCount(0);
});

test("for everybody else there is no inbox", async ({ page, person }) => {
  await register(page, person);
  await open(page, "/sign-in?next=/inbox");
  await signIn(page, person);
  await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
});
```

The page is not linked yet: put it where your visitors look for it. Whoever reads `/inbox` needs a row in `staff`, see [staff.md](staff.md).
