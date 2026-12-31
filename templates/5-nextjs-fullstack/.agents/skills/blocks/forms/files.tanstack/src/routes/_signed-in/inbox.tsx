import { createFileRoute } from "@tanstack/react-router";
import { readInbox } from "../../features/forms/functions.ts";
import { Inbox } from "../../features/forms/Inbox.tsx";
import { titled } from "../../lib/seo.ts";

/** Only for staff. For everybody else there is no such page. */
export const Route = createFileRoute("/_signed-in/inbox")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.forms.inbox.title) }] }),
  loader: () => readInbox(),
  component: Messages,
});

function Messages() {
  const t = Route.useRouteContext().words.forms.inbox;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <Inbox rows={Route.useLoaderData()} t={t} />
    </div>
  );
}
