import { createFileRoute } from "@tanstack/react-router";
import { readPerson } from "../../../features/staff/functions.ts";
import { Person } from "../../../features/staff/Person.tsx";
import { titled } from "../../../lib/seo.ts";

/** Only for staff. For everybody else there is no such page. */
export const Route = createFileRoute("/_signed-in/people/$id")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.staff.title) }] }),
  loader: ({ params }) => readPerson({ data: { id: params.id } }),
  component: PersonPage,
});

function PersonPage() {
  const { words } = Route.useRouteContext();
  return (
    <div className="page section stack">
      <Person person={Route.useLoaderData()} t={words.staff} />
    </div>
  );
}
