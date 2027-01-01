import { createFileRoute } from "@tanstack/react-router";
import { readNotices } from "../../features/notices/functions.ts";
import { Notices } from "../../features/notices/Notices.tsx";
import { titled } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

export const Route = createFileRoute("/_signed-in/notices")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.notices.title) }] }),
  loader: () => readNotices(),
  component: NoticesPage,
});

function NoticesPage() {
  const t = useWords().notices;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <Notices notices={Route.useLoaderData()} t={t} />
    </div>
  );
}
