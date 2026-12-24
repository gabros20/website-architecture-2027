import { createFileRoute, notFound } from "@tanstack/react-router";
import { Builds } from "../../../features/builds/Builds.tsx";
import { canBuild, getBuilds } from "../../../features/builds/functions.ts";
import { titled } from "../../../lib/seo.ts";

export const Route = createFileRoute("/_signed-in/assistant/builds")({
  // GitHub sends people back with this when it didn't work.
  validateSearch: (search): { failed?: boolean } => (search.failed ? { failed: true } : {}),
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.builds.title) }] }),
  loader: async () => {
    if (!(await canBuild())) throw notFound();
    return getBuilds();
  },
  staleTime: 0,
  component: function Page() {
    return <Builds {...Route.useLoaderData()} failed={!!Route.useSearch().failed} />;
  },
});
