import { createFileRoute } from "@tanstack/react-router";
import { readPeople } from "../../../features/staff/functions.ts";
import { Search } from "../../../features/staff/input.ts";
import { People } from "../../../features/staff/People.tsx";
import { titled } from "../../../lib/seo.ts";

/** Only for staff. For everybody else there is no such page. */
export const Route = createFileRoute("/_signed-in/people/")({
  validateSearch: Search,
  loaderDeps: ({ search }) => search,
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.staff.title) }] }),
  loader: ({ deps }) => readPeople({ data: deps }),
  component: PeoplePage,
});

function PeoplePage() {
  const t = Route.useRouteContext().words.staff;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <People {...Route.useLoaderData()} t={t} />
    </div>
  );
}
