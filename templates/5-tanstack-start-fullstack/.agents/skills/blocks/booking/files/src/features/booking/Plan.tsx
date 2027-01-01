"use client";

import type { SubmitEvent } from "react";
import { Field } from "../../lib/Field.tsx";
import { Sure } from "../../lib/Sure.tsx";
import { useChange } from "../../lib/useChange.tsx";
import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { type Decide, when } from "./booking.ts";
import { decideBooking } from "./actions.ts";
import type { plan } from "./store.server.ts";

type Rows = Awaited<ReturnType<typeof plan>>;

/** What is ahead, for staff. What waits for an answer comes first. */
export function Plan({ rows: { keys, ahead, closed }, t }: { rows: Rows; t: Words["booking"] }) {
  const { locale } = useLanguage();
  const { change, off, wrong } = useChange();
  const act = (to: Decide) => change(() => decideBooking(to));
  async function close(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const { key, starts, ends } = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (await act({ act: "close", key: key!, starts: starts!, ends: ends! })) form.reset();
  }

  const titleOf = (offer: string) => t.offers[offer as keyof typeof t.offers]?.title ?? offer;
  const list = (some: Rows["ahead"]) =>
    some.map(({ id, version, offer, state, starts, ends, until, zone, name, email, note }) => (
      <article className="card stack readable" key={id}>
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
          <Sure
            ask={t.plan.sure}
            yes={state === "asked" ? t.plan.decline : t.plan.cancel}
            no={t.plan.keep}
            className="button"
            off={off}
            run={() => act({ act: "cancel", id, version })}
          >
            {state === "asked" && (
              <button className="button main" disabled={off} onClick={() => void act({ act: "accept", id, version })}>
                {t.plan.accept}
              </button>
            )}
          </Sure>
        </div>
      </article>
    ));
  const asked = ahead.filter((one) => one.state === "asked");
  const booked = ahead.filter((one) => one.state === "booked");
  const nameOf = (key: string) => t.things[key] ?? key;
  return (
    <>
      {wrong}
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
        {closed.length > 0 && (
          <ul className="stack">
            {closed.map(({ id, key, starts, ends, zone }) => (
              <li className="cluster between" key={id}>
                <span>
                  {nameOf(key)}: {when({ starts }, locale, zone)} – {when({ starts: ends }, locale, zone)}
                </span>
                <button className="button" disabled={off} onClick={() => void act({ act: "open", id })}>
                  {t.plan.open}
                </button>
              </li>
            ))}
          </ul>
        )}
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
            <button className="button" disabled={off}>
              {t.plan.close}
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
