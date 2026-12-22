import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { getUser } from "../features/account/functions.ts";
import { cancelReservation, myReservations } from "../features/reservations/functions.ts";

export const Route = createFileRoute("/my")({
  // Sends visitors to the login. The server functions check again, because anyone can call those directly.
  beforeLoad: async ({ location }) => {
    if (!(await getUser())) throw redirect({ to: "/sign-in", search: { next: location.href } });
  },
  loader: () => myReservations(),
  head: () => ({ meta: [{ title: "My reservations | Full-stack React" }, { name: "robots", content: "noindex" }] }),
  component: MyReservations,
});

function MyReservations() {
  const reservations = Route.useLoaderData();
  const router = useRouter();
  const [error, setError] = useState("");

  async function drop(id: string) {
    setError("");
    try {
      await cancelReservation({ data: { id } });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "That did not work.");
    }
    await router.invalidate();
  }

  return (
    <div className="page section stack">
      <h1>My reservations</h1>
      {error && (
        <p className="notice danger" role="alert">
          {error}
        </p>
      )}
      {reservations.length === 0 ? (
        <div className="empty stack">
          <h2>Nothing reserved</h2>
          <Link className="button main" to="/tools">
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
                    <button className="button" onClick={() => void drop(id)}>
                      Cancel<span className="sr"> {tool}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
