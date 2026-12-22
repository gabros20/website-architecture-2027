import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { getTool } from "../../features/catalogue/functions.ts";
import { daysOf, today } from "../../features/reservations/reservation.ts";
import { ReserveForm } from "../../features/reservations/ReserveForm.tsx";
import { seo } from "../../lib/seo.ts";

export const Route = createFileRoute("/tools/$id")({
  loader: ({ params }) => getTool({ data: { id: params.id } }),
  head: ({ loaderData, matches }) =>
    loaderData
      ? seo({
          matches,
          path: `/tools/${loaderData.tool.id}`,
          title: `${loaderData.tool.name}, by the day | Full-stack React`,
          description: `${loaderData.tool.note} €${loaderData.tool.day} a day, €${loaderData.tool.deposit} deposit.`,
        })
      : {},
  component: ToolPage,
});

const root = getRouteApi("__root__");
const dayName = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function ToolPage() {
  const { tool, taken } = Route.useLoaderData();
  const { user } = root.useLoaderData();
  return (
    <div className="page section split">
      <div className="stack">
        <img className="photo" src={`/photos/${tool.id}.webp`} alt="" width="960" height="640" fetchPriority="high" />
        <h1>{tool.name}</h1>
        <p className="muted">{tool.note}</p>
        <dl className="facts">
          <dt>Price</dt>
          <dd>€{tool.day} a day</dd>
          <dt>Deposit</dt>
          <dd>€{tool.deposit}</dd>
          <dt>Weight</dt>
          <dd>{tool.weight} kg</dd>
        </dl>
        <h2>Next two weeks</h2>
        <ol className="days">
          {daysOf(today(), 14).map((day) => (
            <li key={day} className={taken.includes(day) ? "taken" : ""}>
              <time dateTime={day}>{dayName.format(new Date(day))}</time>
              <span className="sr">{taken.includes(day) ? " taken" : " free"}</span>
            </li>
          ))}
        </ol>
      </div>
      {user ? (
        <ReserveForm toolId={tool.id} />
      ) : (
        <div className="card stack">
          <h2>Reserve it</h2>
          <p className="muted">You need an account, so we know who has the machine.</p>
          <Link className="button main" to="/sign-in" search={{ next: `/tools/${tool.id}` }}>
            Sign in to reserve
          </Link>
        </div>
      )}
    </div>
  );
}
