"use client";

import { Form } from "../../lib/Form.tsx";
import { useCall } from "../../lib/useCall.ts";
import { useChange } from "../../lib/useChange.tsx";
import { useTime } from "../../lib/useTime.ts";
import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { localize } from "../../words/locales.ts";
import { restorePerson, suspendPerson } from "./actions.ts";
import { Why } from "./input.ts";
import type { personPage } from "./store.server.ts";

interface Props {
  person: NonNullable<Awaited<ReturnType<typeof personPage>>>;
  t: Words["staff"];
}

/** One account: what it is, what staff may do, and what they did. */
export function Person({ person, t }: Props) {
  const call = useCall();
  const { change, off, wrong } = useChange();
  const { day, time } = useTime();
  const { locale } = useLanguage();
  const { id, name, email, confirmed, createdAt, suspended, since, isStaff, history } = person;
  const why = (reason: string) =>
    Object.hasOwn(t.reasons, reason) ? t.reasons[reason as keyof typeof t.reasons] : reason;
  return (
    <>
      <p>
        <a href={localize("/people", locale)}>{t.title}</a>
      </p>
      <h1>{name}</h1>
      <dl className="facts">
        <dt>{t.email}</dt>
        <dd>
          {email} {!confirmed && <span className="badge">{t.unconfirmed}</span>}
        </dd>
        <dt>{t.since}</dt>
        <dd>{day(createdAt)}</dd>
      </dl>
      {isStaff ? (
        <p className="muted">{t.isStaff}</p>
      ) : suspended ? (
        <section className="card stack readable">
          <h2>{t.restore.title}</h2>
          <p>
            {why(suspended)} <span className="muted">{since && time(since)}</span>
          </p>
          <p>{t.restore.text}</p>
          <div>
            <button
              type="button"
              className="button main"
              disabled={off}
              onClick={() => void change(() => restorePerson({ id }))}
            >
              {t.restore.send}
            </button>
          </div>
          {wrong}
        </section>
      ) : (
        <section className="card stack">
          <h2>{t.suspend.title}</h2>
          <p>{t.suspend.text}</p>
          <Form
            schema={Why}
            fields={[{ name: "reason", label: t.suspend.reason, autoComplete: "off", choices: t.reasons }]}
            run={({ reason }) => call(() => suspendPerson({ id, reason }))}
            send={t.suspend.send}
          />
        </section>
      )}
      <section className="stack">
        <h2>{t.history.title}</h2>
        {history.length === 0 && <p className="empty">{t.history.none}</p>}
        <ul className="stack">
          {history.map((line) => (
            <li className="cluster between" key={line.id}>
              <span>
                <strong>{Object.hasOwn(t.did, line.did) ? t.did[line.did as keyof typeof t.did] : line.did}</strong>
                {line.reason && `: ${why(line.reason)}`}
              </span>
              <span className="muted">
                {line.by ?? t.history.gone}, <time dateTime={line.createdAt.toISOString()}>{time(line.createdAt)}</time>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
