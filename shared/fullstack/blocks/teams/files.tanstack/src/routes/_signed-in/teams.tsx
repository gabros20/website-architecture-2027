import { createFileRoute } from "@tanstack/react-router";
import { readTeams } from "../../features/teams/functions.ts";
import { Teams } from "../../features/teams/Teams.tsx";
import { titled } from "../../lib/seo.ts";

export const Route = createFileRoute("/_signed-in/teams")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.teams.list.title) }] }),
  loader: () => readTeams(),
  component: Page,
});

function Page() {
  const t = Route.useRouteContext().words.teams;
  return (
    <div className="page section stack">
      <h1>{t.list.title}</h1>
      <Teams teams={Route.useLoaderData()} t={t} />
    </div>
  );
}
