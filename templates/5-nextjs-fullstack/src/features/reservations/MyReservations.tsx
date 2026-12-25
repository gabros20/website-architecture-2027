"use client";

import { useState, useTransition } from "react";
import { Progress } from "../../lib/Progress.tsx";
import { useProblem } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { cancelReservation } from "./actions.ts";

interface Row {
  id: string;
  machine: string;
  from: string;
  /** The day as this language writes it. */
  date: string;
  days: number;
  /** The machine is with its person, so there is nothing to cancel. */
  out: boolean;
}

export function MyReservations({ rows, t }: { rows: Row[]; t: Words["mine"] }) {
  const say = useProblem();
  const [error, setError] = useState<string | null>(null);
  const [dropping, startTransition] = useTransition();

  function drop(id: string) {
    setError(null);
    startTransition(async () => {
      // A call that never arrived throws, and so does one whose action is gone after a new deployment.
      setError(await cancelReservation({ id }).catch(() => "failed"));
    });
  }

  return (
    <>
      {dropping && <Progress />}
      {error && (
        <p className="notice danger" role="alert">
          {say(error)}
        </p>
      )}
      {rows.length > 0 && (
        <div className="scroll" role="region" aria-label={t.table} tabIndex={0}>
          <table className="table bookings">
            <thead>
              <tr>
                <th>{t.machine}</th>
                <th>{t.from}</th>
                <th>{t.days}</th>
                <th>
                  <span className="sr">{t.action}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, machine, from, date, days, out }) => (
                <tr key={id}>
                  <td>{machine}</td>
                  <td>
                    <time dateTime={from}>{date}</time>
                  </td>
                  <td>{days}</td>
                  <td className="num">
                    {out ? (
                      t.out
                    ) : (
                      <button className="button" disabled={dropping} onClick={() => drop(id)}>
                        {t.cancel}
                        <span className="sr"> {machine}</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
