import { createFileRoute } from "@tanstack/react-router";
import { readAccess } from "../../features/access/functions.ts";
import { Mine } from "../../features/access/Mine.tsx";
import { titled } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

export const Route = createFileRoute("/_signed-in/mine")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.access.title) }] }),
  loader: () => readAccess(),
  component: MinePage,
});

function MinePage() {
  const t = useWords().access;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <Mine {...Route.useLoaderData()} t={t} />
    </div>
  );
}
