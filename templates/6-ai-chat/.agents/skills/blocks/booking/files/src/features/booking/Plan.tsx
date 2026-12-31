"use client";

import { type SubmitEvent, useState } from "react";
import { Field } from "../../lib/Field.tsx";
import { Progress } from "../../lib/Progress.tsx";
import { useReady } from "../../lib/ready.ts";
import { useLanguage, useProblem } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { type Decide, when } from "./booking.ts";
import type { plan } from "./store.server.ts";
import { useDecide } from "./useDecide.ts";

type Rows = Awaited<ReturnType<typeof plan>>;

/** What is ahead, for staff. What waits for an answer comes first. */
export function Plan({ rows: { keys, ahead, closed }, t }: { rows: Rows; t: Words["booking"] }) {
  const { locale } = useLanguage();
  const say = useProblem();
  const decide = useDecide();
  const isReady = useReady();
  const [busy, setBusy] = useState(false);
  /** The booking whose "Cancel" was clicked once. */
  const [sure, setSure] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const isOff = busy || !isReady;

  async function act(to: Decide) {
    setBusy(true);
    const problem = await decide(to);
    setFailed(problem);
    setBusy(false);
    return !problem;
  }
  async function close(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const { key, starts, ends } = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (await act({ act: "close", key: key!, starts: starts!, ends: ends! })) form.reset();
  }

  const titleOf = (offer: string) => t.offers[offer as keyof typeof t.offers]?.title ?? offer;
  const list = (some: Rows["ahead"]) =>
    some.map(({ id, version, offer, state, starts, ends, until, zone, name, email, note }) => (
      <article className="card stack" key={id}>
        <h3>{when({ starts, ends }, locale, zone)}</h3>
        <p className="cluster muted">
          <span>{titleOf(offer)}</span>
          <span>{name}</span>
          <a href={`mailto:${email}`}>{email}</a>
        </p>
        {note && <p className="note">{note}</p>}
        {until && (
          <p className="muted">
            {t.plan.until} {when({ starts: until }, locale, zone)}
          </p>
        )}
        <div className="cluster">
          {state === "asked" && (
            <button className="button main" disabled={isOff} onClick={() => void act({ act: "accept", id, version })}>
              {t.plan.accept}
            </button>
          )}
          <button
            className="button"
            disabled={isOff}
            onClick={() => (sure === id ? void act({ act: "cancel", id, version }) : setSure(id))}
          >
            {sure === id ? t.plan.sure : state === "asked" ? t.plan.decline : t.plan.cancel}
          </button>
        </div>
      </article>
    ));
  const asked = ahead.filter((one) => one.state === "asked");
  const booked = ahead.filter((one) => one.state === "booked");
  const nameOf = (key: string) => t.things[key] ?? key;
  return (
    <>
      {busy && <Progress />}
      {failed && (
        <p className="notice danger" role="alert">
          {say(failed)}
        </p>
      )}
      {asked.length > 0 && (
        <section className="stack">
          <h2>{t.plan.asked}</h2>
          {list(asked)}
        </section>
      )}
      <section className="stack">
        <h2>{t.plan.ahead}</h2>
        {booked.length ? list(booked) : <p className="empty">{t.plan.none}</p>}
      </section>
      <section className="stack">
        <h2>{t.plan.closed}</h2>
        <p className="muted">{t.plan.closedText}</p>
        {closed.map(({ id, key, starts, ends, zone }) => (
          <p className="cluster" key={id}>
            <span>
              {nameOf(key)}: {when({ starts }, locale, zone)} – {when({ starts: ends }, locale, zone)}
            </span>
            <button className="button" disabled={isOff} onClick={() => void act({ act: "open", id })}>
              {t.plan.open}
            </button>
          </p>
        ))}
        <form className="card stack" method="post" onSubmit={(event) => void close(event)}>
          <Field label={t.plan.thing}>
            {(props) => (
              <select className="input" name="key" {...props}>
                {keys.map((key) => (
                  <option key={key} value={key}>
                    {nameOf(key)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={t.plan.from}>
            {(props) => <input className="input" type="datetime-local" name="starts" required {...props} />}
          </Field>
          <Field label={t.plan.to}>
            {(props) => <input className="input" type="datetime-local" name="ends" required {...props} />}
          </Field>
          <div className="cluster">
            <button className="button" disabled={isOff}>
              {t.plan.close}
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
