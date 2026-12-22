import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { getUser } from "../features/account/functions.ts";
import { cancelReservation, myReservations } from "../features/reservations/functions.ts";
import { problem, useWords } from "../words/index.ts";

export const Route = createFileRoute("/my")({
  // Sends visitors to the login. The server functions check again, because anyone can call those directly.
  beforeLoad: async ({ location }) => {
    if (!(await getUser())) throw redirect({ to: "/sign-in", search: { next: location.href } });
  },
  loader: () => myReservations(),
  head: ({ match }) => ({
    meta: [{ title: match.context.words.mine.title }, { name: "robots", content: "noindex" }],
  }),
  component: MyReservations,
});

function MyReservations() {
  const reservations = Route.useLoaderData();
  const router = useRouter();
  const words = useWords();
  const t = words.mine;
  const date = new Intl.DateTimeFormat(words.intl, { dateStyle: "medium", timeZone: "UTC" });
  const [error, setError] = useState("");

  async function drop(id: string) {
    setError("");
    try {
      await cancelReservation({ data: { id } });
    } catch (caught) {
      setError(problem(words, caught));
    }
    await router.invalidate();
  }

  return (
    <div className="page section stack">
      <h1>{t.heading}</h1>
      {error && (
        <p className="notice danger" role="alert">
          {error}
        </p>
      )}
      {reservations.length === 0 ? (
        <div className="empty stack">
          <h2>{t.empty}</h2>
          <Link className="button main" to="/tools">
            {t.see}
          </Link>
        </div>
      ) : (
        <div className="scroll" role="region" aria-label={t.table} tabIndex={0}>
          <table className="table">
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
              {reservations.map(({ id, toolId, tool: stored, from, days }) => {
                const tool = words.machines[toolId]?.name ?? stored;
                return (
                  <tr key={id}>
                    <td>{tool}</td>
                    <td>
                      <time dateTime={from}>{date.format(new Date(from))}</time>
                    </td>
                    <td>{days}</td>
                    <td className="num">
                      <button className="button" onClick={() => void drop(id)}>
                        {t.cancel}
                        <span className="sr"> {tool}</span>
                      </button>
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
