import { createFileRoute } from "@tanstack/react-router";
import { getPlans } from "../../../features/team/functions.ts";
import { Plans } from "../../../features/team/Plans.tsx";
import { titled } from "../../../lib/seo.ts";

export const Route = createFileRoute("/_signed-in/assistant/plans")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.team.plans.title) }] }),
  loader: () => getPlans(),
  staleTime: 0,
  component: function Page() {
    return <Plans {...Route.useLoaderData()} />;
  },
});
