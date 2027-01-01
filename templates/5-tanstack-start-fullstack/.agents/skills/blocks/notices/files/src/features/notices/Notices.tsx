"use client";

import { useChange } from "../../lib/useChange.tsx";
import { useTime } from "../../lib/useTime.ts";
import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { localize } from "../../words/locales.ts";
import { haveRead } from "./actions.ts";
import { COUNT, leadsTo, say } from "./notice.ts";
import type { noticesOf } from "./store.server.ts";

interface Props {
  notices: Awaited<ReturnType<typeof noticesOf>>;
  t: Words["notices"];
}

/** The newest thirty, and one button for all of them. */
export function Notices({ notices, t }: Props) {
  const { locale } = useLanguage();
  const { change, off, wrong } = useChange();
  const { time } = useTime();
  const [first] = notices;
  async function read() {
    if (await change(() => haveRead({ newest: first!.id }))) dispatchEvent(new Event(COUNT));
  }
  if (!first) return <p className="empty">{t.none}</p>;
  return (
    <>
      {notices.some((one) => !one.readAt) && (
        <div>
          <button type="button" className="button" disabled={off} onClick={() => void read()}>
            {t.read}
          </button>
        </div>
      )}
      {wrong}
      <ul className="stack">
        {notices.map(({ id, what, readAt, createdAt }) => {
          const sentence = say(t.kinds[what.kind], what);
          const to = leadsTo(what);
          return (
            <li className="card readable cluster between" key={id}>
              <span>
                {to ? <a href={localize(to, locale)}>{sentence}</a> : sentence}{" "}
                {!readAt && <span className="badge">{t.new}</span>}
              </span>
              <time className="small muted" dateTime={createdAt.toISOString()}>
                {time(createdAt)}
              </time>
            </li>
          );
        })}
      </ul>
    </>
  );
}
