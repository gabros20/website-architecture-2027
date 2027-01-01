import { createFileRoute } from "@tanstack/react-router";
import { readKeys } from "../../features/keys/functions.ts";
import { Keys } from "../../features/keys/Keys.tsx";
import { titled } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

export const Route = createFileRoute("/_signed-in/keys")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.keys.title) }] }),
  loader: () => readKeys(),
  component: KeysPage,
});

function KeysPage() {
  const t = useWords().keys;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <p className="readable">{t.about}</p>
      <Keys {...Route.useLoaderData()} t={t} />
    </div>
  );
}
