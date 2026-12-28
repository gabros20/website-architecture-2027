# Forms that anybody may send

A contact page, a booking request, a newsletter sign-up: a message from somebody without an account, that must not get lost. This brings the page `/contact`, the mail about each message, and `/inbox`, where staff read what came in.

- **The message is saved first, and its mail is planned in the same transaction.** When the mail service is down the visitor notices nothing, and the mail goes out later ([jobs.md](jobs.md)).
- **It works without scripts.** A plain HTML form with `action="/api/forms/contact"` is enough. The visitor comes back to the same page at `#sent` or `#unsent`.
- **Nothing is thrown away for looking like spam.** Filled traps, many links and floods wait on a shelf in `/inbox`, and one mail a day says so. Every rule is wrong sometimes, and nobody would notice.
- **The visitor gets no copy.** Anybody could type the address of a stranger and write to them through you.
- The mail goes to `FORM_TO` and an answer to it goes to the visitor. Neither comes from the browser.
- One visitor sends five messages in ten minutes, one form 60 in an hour. The numbers are in `answer.server.ts` and `store.server.ts`.
- Messages are deleted after a year, the shelf after 30 days, and staff can delete one at once. Say the same in your privacy notice.

Another form is a line in `form.ts` and its fields on a page. Give it an `email` field, for the answer. When real spam gets through all of this, add a challenge that you host yourself, such as [ALTCHA](https://github.com/altcha-org/altcha): put its result into `suspicion`, so a wrong answer means the shelf and not a lost message.

**From a static site**, let its host pass `/api/forms/*` on to this app. The browser then sees one address, so it needs no permission for other sites, and the form above works as it is.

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
export type FormName = keyof typeof forms;
export const isForm = (name: string): name is FormName => Object.hasOwn(forms, name);

/** A field that people don't see. Programs fill it in, and so do some password managers: it is a hint, not a proof. */
export const TRAP = "website";

/** Why a message waits for somebody to look at it, or null. Nothing is thrown away: every rule is wrong sometimes. */
export function suspicion(fields: Record<string, string>, trap: string) {
  const all = Object.values(fields).join("\n");
  if (trap) return "trap";
  if (/<a\s|\[url|\[link/i.test(all) || (all.match(/https?:\/\//gi) ?? []).length > 3) return "links";
  if (/https?:|www\./i.test(fields.name ?? "")) return "links";
  return null;
}

/** What staff do with a message: mail it after all, or delete it. */
export const Move = z.object({ id: z.uuid(), to: z.enum(["mail", "nowhere"]) });
export type Move = z.infer<typeof Move>;
```

```ts title="src/features/forms/tables.server.ts"
import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";

export const messages = pgTable(
  "messages",
  {
    id: uuid().primaryKey().defaultRandom(),
    form: text().notNull(),
    fields: jsonb().$type<Record<string, string>>().notNull(),
    /** The language of the page it came from. The mail about it is in the same one. */
    locale: text().notNull(),
    /** On the shelf, and why. Null: it went on by mail. */
    shelf: text({ enum: ["trap", "links", "flood"] }),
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
import { type FormName, suspicion } from "./form.ts";
import { messages } from "./tables.server.ts";

const HOUR = 3600;
/** More than this from one form in an hour are not mailed. They wait on the shelf, and an alarm says so. */
export const MOST = 60;
/** Days until a message is deleted. Your privacy notice has to say the same. */
const DAYS = { mailed: 365, shelf: 30 };
const stay = (days: number) => sql`now() + interval '1 day' * ${days}`;

export interface Message {
  form: FormName;
  fields: Record<string, string>;
  locale: string;
  trap?: string;
}

/** Keeps a message, and plans the mail about it in the same transaction: there is never one without the other. */
export const receive = (db: Db, { form, fields, locale, trap = "" }: Message) =>
  db.transaction(async (tx) => {
    const day = new Date().toISOString().slice(0, 10);
    const once = createHash("sha256")
      .update(JSON.stringify([form, fields, day]))
      .digest("base64url");
    const flood = !(await allow(tx, `form:${form}`, { most: MOST, seconds: HOUR }));
    const shelf = suspicion(fields, trap) ?? (flood ? "flood" : null);
    const until = stay(shelf ? DAYS.shelf : DAYS.mailed);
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
    if (await allow(tx, `shelf:${form}`, { most: 1, seconds: 24 * HOUR }))
      await later(tx, "shelfMail", { form, locale }, { at: new Date(Date.now() + 24 * HOUR * 1000) });
    if (flood && (await allow(tx, `flood:${form}`, { most: 1, seconds: HOUR })))
      await later(tx, "tell", {
        text: `More than ${MOST} messages in an hour from the form "${form}". The rest waits in /inbox.`,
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
      .set({ shelf: null, until: stay(DAYS.mailed) })
      .where(and(eq(messages.id, id), isNotNull(messages.shelf), asStaff(tx, staffId)))
      .returning({ id: messages.id });
    if (message) await later(tx, "formMail", { id });
    return !!message;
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
import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { sendMail } from "../../server/mail.server.ts";
import { formMails } from "../../words/form-mails.ts";
import { type Locale, localize } from "../../words/locales.ts";
import type { Job } from "../jobs/store.server.ts";
import { messages } from "./tables.server.ts";

function box() {
  const { FORM_TO, SITE_URL } = env();
  if (!FORM_TO && process.env.NODE_ENV === "production") throw new Error("FORM_TO is missing");
  return { to: FORM_TO ?? "you", inbox: (locale: Locale) => SITE_URL + localize("/inbox", locale) };
}
const wordsIn = (locale: string) => formMails[locale as Locale] ?? formMails.en;

/** The mail about one message. An answer to it goes to the visitor. The visitor gets no copy: anybody could type a
 * stranger's address and write to them through us. */
export async function formMail({ id: key, data }: Job, db: Db) {
  const { to, inbox } = box();
  const [message] = await db
    .select()
    .from(messages)
    .where(eq(messages.id, (data as { id: string }).id));
  if (!message) return;
  const { form, fields, locale } = message;
  const text = Object.entries(fields).map(([name, value]) => `${name}: ${value}`);
  const { subject, end } = wordsIn(locale).message(form, inbox(locale as Locale));
  await sendMail({ to, subject, text: `${text.join("\n\n")}\n\n${end}`, replyTo: fields.email, key });
}

/** Once a day, when something landed on the shelf. */
export async function shelfMail({ id: key, data }: Job, db: Db) {
  const { form, locale } = data as { form: string; locale: Locale };
  const { to, inbox } = box();
  const waiting = and(
    eq(messages.form, form),
    isNotNull(messages.shelf),
    gt(messages.createdAt, sql`now() - interval '25 hours'`),
  );
  const count = await db.$count(messages, waiting);
  if (count > 0) await sendMail({ to, ...wordsIn(locale).shelf(count, inbox(locale)), key });
}
```

```ts title="src/features/forms/answer.server.ts"
import type { Db } from "../../server/db.server.ts";
import { localeOf } from "../../words/locales.ts";
import { z } from "../../lib/zod.ts";
import { allow, visitorOf } from "../limits/store.server.ts";
import { forms, isForm, TRAP } from "./form.ts";
import { receive } from "./store.server.ts";

const MOST_BYTES = 64 * 1024;

/** What was sent, or null when it is too big or not a form. A sender can lie about the length, so this counts. */
async function read(request: Request) {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.length;
    if (size > MOST_BYTES) return null;
    parts.push(part);
  }
  const headers = { "content-type": request.headers.get("content-type") ?? "" };
  const sent = await new Response(Buffer.concat(parts), { headers }).formData().catch(() => null);
  return (
    sent && Object.fromEntries([...sent].filter((field): field is [string, string] => typeof field[1] === "string"))
  );
}

/** The page with the form. Only its path is used, so this never leads to another site. */
function pageOf(request: Request) {
  const page = request.headers.get("referer") ?? "";
  return URL.canParse(page) ? new URL(page).pathname.replace(/^\/+/, "/") : "/";
}

/**
 * Takes a form from anybody. With "Accept: application/json" the answer is a problem code, or null. A plain HTML form
 * works too, without any script and on a static site: the visitor goes back to their page, to #sent or #unsent.
 */
export async function answerForm(request: Request, name: string, { db, wake }: { db: Db; wake: () => void }) {
  if (!isForm(name)) return new Response(null, { status: 404 });
  const page = pageOf(request);
  const say = (status: number, problem: string | null, wrong?: object) =>
    request.headers.get("accept")?.includes("application/json")
      ? Response.json({ problem, wrong }, { status })
      : new Response(null, { status: 303, headers: { location: `${page}#${problem ? "unsent" : "sent"}` } });
  try {
    const sent = await read(request);
    if (!sent) return say(413, "tooLong");
    const checked = forms[name].safeParse(sent);
    if (!checked.success) return say(422, "failed", z.flattenError(checked.error).fieldErrors);
    const visitor = visitorOf(request);
    if (visitor && !(await allow(db, `form:${name}:${visitor}`, { most: 5, seconds: 600 }))) return say(429, "tooMany");
    await receive(db, { form: name, fields: checked.data, locale: localeOf(page), trap: sent[TRAP] ?? "" });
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
  shelf: "trap" | "links" | "flood" | null;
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
          <a href={`mailto:${email}`}>{email}</a>
          <time dateTime={createdAt.toISOString()}>{time.format(createdAt)} UTC</time>
          {shelf && <span className="badge warning">{t[shelf]}</span>}
        </p>
        {Object.entries(rest).map(([field, value]) => (
          <p key={field}>{value}</p>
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

```css title="src/features/forms/forms.css"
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
// What you get when a visitor sends a form. Nothing a visitor wrote is in the subject.
import { brand } from "../lib/brand.ts";

export const formMails = {
  en: {
    message: (form: string, link: string) => ({
      subject: `New message at ${brand} (${form})`,
      end: `--\nAnswer this mail to write back. All messages: ${link}`,
    }),
    shelf: (count: number, link: string) => ({
      subject: `Messages that may be spam at ${brand}: ${count}`,
      text: `They were not mailed to you. Have a look whether a real one is among them. After 30 days they are deleted.\n\n${link}`,
    }),
  },
  // hungarian:start
  hu: {
    message: (form: string, link: string) => ({
      subject: `Új üzenet érkezett: ${brand} (${form})`,
      end: `--\nHa erre a levélre válaszolsz, a feladónak írsz. Az összes üzenet: ${link}`,
    }),
    shelf: (count: number, link: string) => ({
      subject: `Spamgyanús üzenetek: ${brand} (${count})`,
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

```css into="src/styles/index.css" after='@import "./site.css";'
@import "../features/forms/forms.css";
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
import { TRAP } from "./form.ts";
import { oldMessages } from "./keep.server.ts";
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
  box.port = String(Number(box.port) + 10);
  return ((await (await page.request.get(box.href)).json()) as string[]).join("\n");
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
