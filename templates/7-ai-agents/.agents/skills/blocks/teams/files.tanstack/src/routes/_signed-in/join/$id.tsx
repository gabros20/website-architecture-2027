import { createFileRoute } from "@tanstack/react-router";
import { readInvitation } from "../../../features/teams/functions.ts";
import { Join } from "../../../features/teams/Join.tsx";
import { titled } from "../../../lib/seo.ts";

export const Route = createFileRoute("/_signed-in/join/$id")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.teams.join.title) }] }),
  loader: ({ params }) => readInvitation({ data: params.id }),
  component: Page,
});

function Page() {
  const t = Route.useRouteContext().words.teams;
  return (
    <div className="page section stack">
      <Join invitation={Route.useLoaderData()} t={t.join} />
    </div>
  );
}
