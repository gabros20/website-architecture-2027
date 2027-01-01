import { createFileRoute, Link } from "@tanstack/react-router";
import { cancelReservation, myReservations } from "../../features/reservations/functions.ts";
import { titled } from "../../lib/seo.ts";
import { useChange } from "../../lib/useChange.tsx";
import { useWords } from "../../words/index.ts";

export const Route = createFileRoute("/_signed-in/my")({
  loader: () => myReservations(),
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.mine.title) }] }),
  component: MyReservations,
});

function MyReservations() {
  const reservations = Route.useLoaderData();
  const { change, off, wrong } = useChange();
  const words = useWords();
  const t = words.mine;
  const date = new Intl.DateTimeFormat(words.intl, { dateStyle: "medium", timeZone: "UTC" });

  return (
    <div className="page section stack">
      <h1>{t.heading}</h1>
      {wrong}
      {reservations.length === 0 ? (
        <div className="empty stack">
          <h2>{t.empty}</h2>
          <Link className="button main" to="/tools">
            {t.see}
          </Link>
        </div>
      ) : (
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
              {reservations.map(({ id, toolId, tool: stored, from, days, out }) => {
                const tool = words.machines[toolId]?.name ?? stored;
                return (
                  <tr key={id}>
                    <td>{tool}</td>
                    <td>
                      <time dateTime={from}>{date.format(new Date(from))}</time>
                    </td>
                    <td>{days}</td>
                    <td className="num">
                      {out ? (
                        t.out
                      ) : (
                        <button
                          className="button"
                          disabled={off}
                          onClick={() => void change(() => cancelReservation({ data: { id } }))}
                        >
                          {t.cancel}
                          <span className="sr"> {tool}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
