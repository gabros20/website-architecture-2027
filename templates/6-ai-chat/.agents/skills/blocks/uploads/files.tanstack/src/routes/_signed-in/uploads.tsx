import { createFileRoute } from "@tanstack/react-router";
import { readUploads } from "../../features/uploads/functions.ts";
import { Uploads } from "../../features/uploads/Uploads.tsx";
import { titled } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

export const Route = createFileRoute("/_signed-in/uploads")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.uploads.title) }] }),
  loader: () => readUploads(),
  component: UploadsPage,
});

function UploadsPage() {
  const t = useWords().uploads;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <Uploads uploads={Route.useLoaderData()} t={t} />
    </div>
  );
}
