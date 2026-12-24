import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { getThreads } from "../../../features/chat/functions.ts";
import { titled } from "../../../lib/seo.ts";
import { useWords } from "../../../words/index.ts";

export const Route = createFileRoute("/_signed-in/chat")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.chat.title) }] }),
  loader: () => getThreads(),
  component: Layout,
});

function Layout() {
  const threads = Route.useLoaderData();
  const t = useWords().chat;
  return (
    <div className="page chats">
      <details className="threads">
        <summary>{t.list}</summary>
        <nav aria-label={t.list} className="stack">
          <Link to="/chat" className="button" activeOptions={{ exact: true }}>
            {t.new}
          </Link>
          {threads.map((thread) => (
            <Link key={thread.id} to="/chat/$id" params={{ id: thread.id }}>
              {thread.title}
            </Link>
          ))}
        </nav>
      </details>
      <Outlet />
    </div>
  );
}
