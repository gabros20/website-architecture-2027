import { createFileRoute } from "@tanstack/react-router";
import { getTeam } from "../../../features/team/functions.ts";
import { Team } from "../../../features/team/Team.tsx";
import { titled } from "../../../lib/seo.ts";

export const Route = createFileRoute("/_signed-in/assistant/team")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.team.title) }] }),
  loader: () => getTeam(),
  staleTime: 0,
  component: function Page() {
    return <Team {...Route.useLoaderData()} />;
  },
});
