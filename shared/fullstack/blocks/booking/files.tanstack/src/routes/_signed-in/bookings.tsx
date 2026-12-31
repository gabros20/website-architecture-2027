import { createFileRoute } from "@tanstack/react-router";
import { readPlan } from "../../features/booking/functions.ts";
import { Plan } from "../../features/booking/Plan.tsx";
import { titled } from "../../lib/seo.ts";

/** Only for staff. For everybody else there is no such page. */
export const Route = createFileRoute("/_signed-in/bookings")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.booking.plan.title) }] }),
  loader: () => readPlan(),
  component: Bookings,
});

function Bookings() {
  const t = Route.useRouteContext().words.booking;
  return (
    <div className="page section stack">
      <h1>{t.plan.title}</h1>
      <Plan rows={Route.useLoaderData()} t={t} />
    </div>
  );
}
