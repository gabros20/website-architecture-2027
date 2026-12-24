import { createFileRoute } from "@tanstack/react-router";
import { AddConnection, ConnectionCard } from "../../features/connections/Connections.tsx";
import { getConnections } from "../../features/connections/functions.ts";
import { titled } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

export const Route = createFileRoute("/_signed-in/connections")({
  // The login of a service sends people back with this when it didn't work.
  validateSearch: (search): { failed?: boolean } => (search.failed ? { failed: true } : {}),
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.connections.title) }] }),
  loader: () => getConnections(),
  staleTime: 0,
  component: Connections,
});

function Connections() {
  const connections = Route.useLoaderData();
  const { failed } = Route.useSearch();
  const t = useWords().connections;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <p className="muted readable">{t.lead}</p>
      {failed && (
        <p className="notice danger" role="alert">
          {t.failed}
        </p>
      )}
      {connections.map((connection) => (
        <ConnectionCard key={connection.id} connection={connection} />
      ))}
      {!connections.length && <p className="empty">{t.none}</p>}
      <AddConnection />
    </div>
  );
}
