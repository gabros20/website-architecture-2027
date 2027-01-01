"use client";

import { Field } from "../../lib/Field.tsx";
import { useTime } from "../../lib/useTime.ts";
import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { localize } from "../../words/locales.ts";
import type { Reason } from "./input.ts";

interface Props {
  people: { id: string; name: string; email: string; createdAt: Date; suspended: Reason | null }[];
  q: string;
  /** There are more than these. */
  isCut: boolean;
  t: Words["staff"];
}

/** Everybody with an account. The search stands in the address, so it can be kept and works without scripts. */
export function People({ people, q, isCut, t }: Props) {
  const { locale } = useLanguage();
  const { day } = useTime();
  const here = localize("/people", locale);
  return (
    <>
      <form className="card stack" role="search" action={here}>
        <Field label={t.find.label}>
          {(field) => <input className="input" type="search" name="q" defaultValue={q} autoComplete="off" {...field} />}
        </Field>
        <div className="cluster">
          <button className="button main">{t.find.send}</button>
          {q && <a href={here}>{t.find.all}</a>}
        </div>
      </form>
      {people.length === 0 && <p className="empty">{t.find.none}</p>}
      <ul className="stack">
        {people.map(({ id, name, email, createdAt, suspended }) => (
          <li className="card cluster between" key={id}>
            <span>
              <a href={`${here}/${id}`}>{name}</a>
              <br />
              <span className="muted">{email}</span>
            </span>
            <span className="cluster">
              {suspended && <span className="badge warning">{t.suspended}</span>}
              <span className="small muted">
                {t.since} {day(createdAt)}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {isCut && <p className="muted">{t.find.more}</p>}
    </>
  );
}
