import { createFileRoute } from "@tanstack/react-router";
import { readTeam } from "../../../features/teams/functions.ts";
import { Team } from "../../../features/teams/Team.tsx";
import { titled } from "../../../lib/seo.ts";

export const Route = createFileRoute("/_signed-in/t/$team")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.teams.list.title) }] }),
  loader: ({ params }) => readTeam({ data: params.team }),
  component: Page,
});

function Page() {
  const t = Route.useRouteContext().words.teams;
  return (
    <div className="page section stack">
      <Team team={Route.useLoaderData()} t={t} />
    </div>
  );
}
