import { createFileRoute } from "@tanstack/react-router";
import { readStuck } from "../../features/mend/functions.ts";
import { Stuck } from "../../features/mend/Stuck.tsx";
import { titled } from "../../lib/seo.ts";

/** Only for staff. For everybody else there is no such page. */
export const Route = createFileRoute("/_signed-in/stuck")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.mend.title) }] }),
  loader: () => readStuck(),
  component: Jobs,
});

function Jobs() {
  const t = Route.useRouteContext().words.mend;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <p className="muted readable">{t.lead}</p>
      <Stuck rows={Route.useLoaderData()} t={t} />
    </div>
  );
}
