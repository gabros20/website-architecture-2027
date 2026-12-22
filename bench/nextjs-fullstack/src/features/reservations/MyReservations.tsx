"use client";

import Link from "next/link";
import { startTransition, useState } from "react";
import { cancelReservation } from "./actions.ts";

interface Reservation {
  id: string;
  tool: string;
  from: string;
  days: number;
}

export function MyReservations({ reservations }: { reservations: Reservation[] }) {
  const [error, setError] = useState("");

  function drop(id: string) {
    setError("");
    startTransition(async () => {
      try {
        setError((await cancelReservation({ id })) ?? "");
      } catch (problem) {
        setError(problem instanceof Error ? problem.message : "That did not work.");
      }
    });
  }

  return (
    <>
      {error && (
        <p className="notice danger" role="alert">
          {error}
        </p>
      )}
      {reservations.length === 0 ? (
        <div className="empty stack">
          <h2>Nothing reserved</h2>
          <Link className="button main" href="/tools">
            See the machines
          </Link>
        </div>
      ) : (
        <div className="scroll" role="region" aria-label="Reservations" tabIndex={0}>
          <table className="table">
            <thead>
              <tr>
                <th>Machine</th>
                <th>Collect on</th>
                <th>Days</th>
                <th>
                  <span className="sr">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {reservations.map(({ id, tool, from, days }) => (
                <tr key={id}>
                  <td>{tool}</td>
                  <td>
                    <time dateTime={from}>{from}</time>
                  </td>
                  <td>{days}</td>
                  <td className="num">
                    <button className="button" onClick={() => drop(id)}>
                      Cancel<span className="sr"> {tool}</span>
                    </button>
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
