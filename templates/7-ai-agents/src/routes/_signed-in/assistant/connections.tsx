import { createFileRoute } from "@tanstack/react-router";
import { Apps } from "../../../features/apps/Apps.tsx";
import { getApps } from "../../../features/apps/functions.ts";
import { AddConnection, ConnectionCard } from "../../../features/connections/Connections.tsx";
import { Allowed } from "../../../features/connections/Allowed.tsx";
import { getAllowed, getConnections } from "../../../features/connections/functions.ts";
import { titled } from "../../../lib/seo.ts";
import { useWords } from "../../../words/index.ts";

export const Route = createFileRoute("/_signed-in/assistant/connections")({
  // The login of a service sends people back with this when it didn't work.
  validateSearch: (search): { failed?: boolean } => (search.failed ? { failed: true } : {}),
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.connections.title) }] }),
  loader: async () => {
    const [connections, allowed, apps] = await Promise.all([getConnections(), getAllowed(), getApps()]);
    return { connections, allowed, apps };
  },
  staleTime: 0,
  component: Connections,
});

function Connections() {
  const { connections, allowed, apps } = Route.useLoaderData();
  const { failed } = Route.useSearch();
  const t = useWords().connections;
  return (
    <>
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
      {allowed.length > 0 && <Allowed rules={allowed} />}
      {apps && <Apps {...apps} />}
    </>
  );
}
