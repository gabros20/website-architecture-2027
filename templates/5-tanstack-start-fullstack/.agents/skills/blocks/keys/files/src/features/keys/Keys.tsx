"use client";

import { useId, useState } from "react";
import { Copy } from "../../lib/Copy.tsx";
import { Form } from "../../lib/Form.tsx";
import { Sure } from "../../lib/Sure.tsx";
import { useCall } from "../../lib/useCall.ts";
import { useChange } from "../../lib/useChange.tsx";
import { useTime } from "../../lib/useTime.ts";
import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { localize } from "../../words/locales.ts";
import { makeKey, removeKey } from "./actions.ts";
import { NewKey } from "./input.ts";
import type { keysOf } from "./store.server.ts";

interface Props {
  keys: Awaited<ReturnType<typeof keysOf>>;
  /** They signed in a moment ago. A key outlives the login it was made with, so only then can they make one. */
  isFresh: boolean;
  t: Words["keys"];
}

/** The keys of whoever is signed in, and a form for a new one. */
export function Keys({ keys, isFresh, t }: Props) {
  const { locale } = useLanguage();
  const call = useCall();
  const { change, off, wrong } = useChange();
  const { day } = useTime();
  const [made, setMade] = useState<string>();
  const here = encodeURIComponent(localize("/keys", locale));
  return (
    <>
      {made && <Made secret={made} t={t} />}
      <section className="card stack">
        <h2>{t.make.title}</h2>
        {isFresh ? (
          <Form
            schema={NewKey}
            fields={[
              { name: "name", label: t.make.name, autoComplete: "off" },
              { name: "may", label: t.make.may, autoComplete: "off", choices: t.may },
              { name: "days", label: t.make.days, autoComplete: "off", choices: t.days },
            ]}
            run={(key) => call(() => makeKey(key), { got: setMade })}
            send={t.make.send}
          />
        ) : (
          <>
            <p>{t.make.again}</p>
            <div>
              <a className="button main" href={localize(`/sign-in?next=${here}`, locale)}>
                {t.make.signIn}
              </a>
            </div>
          </>
        )}
      </section>
      {wrong}
      {keys.length === 0 && <p className="empty">{t.none}</p>}
      <ul className="stack">
        {keys.map(({ id, name, may, endsAt, usedAt, isOver }) => (
          <li className="card readable cluster between" key={id}>
            <span>
              <strong>{name}</strong> <span className="badge">{isOver ? t.over : t.may[may]}</span>
              <br />
              <span className="small muted">
                {isOver ? t.ended : t.ends} {day(endsAt)}, {usedAt ? `${t.used} ${day(usedAt)}` : t.unused}
              </span>
            </span>
            <span className="cluster">
              <Sure
                ask={t.remove.ask}
                yes={t.remove.yes}
                no={t.remove.no}
                label={`${t.remove.yes} ${name}`}
                off={off}
                run={() => change(() => removeKey({ id }))}
              />
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** The only time anybody sees the key. */
function Made({ secret, t }: { secret: string; t: Words["keys"] }) {
  const id = useId();
  return (
    <section className="card stack" role="status">
      <h2>
        <label htmlFor={id}>{t.made.title}</label>
      </h2>
      <p>{t.made.text}</p>
      <input
        id={id}
        className="input"
        readOnly
        value={secret}
        spellCheck={false}
        onFocus={(event) => event.currentTarget.select()}
      />
      <div>
        <Copy text={secret} label={t.made.copy} done={t.made.copied} className="button" />
      </div>
    </section>
  );
}

/** For the account page, beside the form for a new password. */
export function ToKeys({ t }: { t: Words["keys"] }) {
  const { locale } = useLanguage();
  return (
    <p>
      <a href={localize("/keys", locale)}>{t.title}</a>
    </p>
  );
}
