"use client";

import { useTime } from "../../lib/useTime.ts";
import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { localize } from "../../words/locales.ts";
import type { myAccess } from "./rights.server.ts";

type All = Awaited<ReturnType<typeof myAccess>>;
type T = Words["access"];

/** A word of the code in the language of the page. One without a sentence stands there as it is. */
const named = (names: Record<string, string>, word: string) => (Object.hasOwn(names, word) ? names[word]! : word);

const isNow = (one: { isOn: boolean }) => one.isOn;

/** What somebody may use and how much is left. First what counts today, then what is over. */
export function Mine({ rights, credits, spent, t }: All & { t: T }) {
  const { intl } = useLanguage();
  const { day, time } = useTime();
  const number = (n: number) => new Intl.NumberFormat(intl).format(n);
  const kinds = [...new Set(credits.filter((one) => one.isOn).map((one) => one.kind))];
  const sum = (kind: string) =>
    credits.reduce((all, one) => (one.isOn && one.kind === kind ? all + one.amount - one.used : all), 0);
  const later = [...rights, ...credits].filter((one) => !one.isOn && new Date(one.starts) > new Date());
  const over = [...rights, ...credits].filter((one) => !one.isOn && !later.includes(one));
  const nameOf = (one: (typeof over)[number]) =>
    "what" in one ? named(t.names, one.what) : `${number(one.amount)} ${named(t.names, one.kind)}`;
  const line = (one: (typeof over)[number], says: string) => (
    <li className="card readable cluster between" key={`${nameOf(one)} ${one.from} ${one.starts.toISOString()}`}>
      <span>
        <strong>{nameOf(one)}</strong>
        <br />
        <span className="small muted">{named(t.from, one.from)}</span>
      </span>
      <span className="muted">{says}</span>
    </li>
  );
  if (rights.length + credits.length === 0) return <p className="empty">{t.none}</p>;
  return (
    <>
      {kinds.map((kind) => (
        // More can be used than there is, after a change to a smaller plan.
        <p key={kind}>
          <strong>
            {number(Math.max(0, sum(kind)))} {named(t.names, kind)}
          </strong>{" "}
          {t.left}
        </p>
      ))}
      <ul className="stack">
        {[...rights.filter(isNow), ...credits.filter(isNow)].map((one) =>
          line(one, one.ends ? `${t.until} ${day(one.ends)}` : t.forGood),
        )}
        {later.map((one) => line(one, `${t.starts} ${day(one.starts)}`))}
      </ul>
      {over.length > 0 && (
        <details className="stack">
          <summary>{t.over}</summary>
          <ul className="stack">
            {over.map((one) =>
              line(one, [one.why && named(t.why, one.why), one.ends && day(one.ends)].filter(Boolean).join(", ")),
            )}
          </ul>
        </details>
      )}
      {spent.length > 0 && (
        <section className="stack">
          <h2>{t.spent}</h2>
          <ul className="stack readable">
            {spent.map((one, i) => (
              <li className="cluster between" key={`${one.id} ${i}`}>
                <span>
                  {number(one.amount)} {named(t.names, one.kind)}
                </span>
                <time className="muted" dateTime={one.at.toISOString()}>
                  {time(one.at)}
                </time>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** For the account page. */
export function ToMine({ t }: { t: T }) {
  const { locale } = useLanguage();
  return (
    <p>
      <a href={localize("/mine", locale)}>{t.title}</a>
    </p>
  );
}
