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
