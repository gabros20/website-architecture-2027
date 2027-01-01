"use client";

import { Sure } from "../../lib/Sure.tsx";
import { useChange } from "../../lib/useChange.tsx";
import { useTime } from "../../lib/useTime.ts";
import type { Words } from "../../words/index.ts";
import { decideJob } from "./actions.ts";

interface Row {
  id: string;
  kind: string;
  data: string;
  due: Date;
  runAt: Date | null;
  tries: number;
  error: string | null;
  isHarmless: boolean;
}

/** One card for each job in trouble. What may happen twice asks before it starts again. */
export function Stuck({ rows, t }: { rows: Row[]; t: Words["mend"] }) {
  const { time } = useTime();
  const { change, off, wrong } = useChange();
  return (
    <>
      {wrong}
      {rows.length === 0 && <p className="empty">{t.none}</p>}
      {rows.map(({ id, kind, data, due, runAt, tries, error, isHarmless }) => {
        const decide = (what: "again" | "gone") => change(() => decideJob({ id, tries, what }));
        return (
          <article className="card stack readable" key={id}>
            <h2 lang="en">{kind}</h2>
            <p className="cluster muted">
              {runAt ? (
                <span>
                  {t.next} <time dateTime={runAt.toISOString()}>{time(runAt)}</time>
                </span>
              ) : (
                <span className="badge warning">{t.over}</span>
              )}
              <span>
                {t.due} <time dateTime={due.toISOString()}>{time(due)}</time>
              </span>
              <span>
                {t.tries} {tries}
              </span>
            </p>
            {error && (
              <p className="small" lang="en">
                {error}
              </p>
            )}
            <details>
              <summary>{t.inside}</summary>
              <pre>
                <code>{data}</code>
              </pre>
            </details>
            {!isHarmless && <p className="notice">{t.look}</p>}
            <div className="cluster">
              {isHarmless ? (
                <button
                  className="button"
                  disabled={off}
                  aria-label={`${t.again} ${kind}`}
                  onClick={() => void decide("again")}
                >
                  {t.again}
                </button>
              ) : (
                <Sure
                  ask={t.sureAgain}
                  yes={t.again}
                  no={t.back}
                  className="button"
                  label={`${t.again} ${kind}`}
                  off={off}
                  run={() => decide("again")}
                />
              )}
              <Sure
                ask={t.sureGo}
                yes={t.go}
                no={t.back}
                label={`${t.go} ${kind}`}
                off={off}
                run={() => decide("gone")}
              />
            </div>
          </article>
        );
      })}
    </>
  );
}
