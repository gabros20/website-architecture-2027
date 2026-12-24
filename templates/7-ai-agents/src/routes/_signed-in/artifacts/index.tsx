import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { deleteArtifact, getArtifacts } from "../../../features/artifacts/functions.ts";
import { useReady } from "../../../lib/ready.ts";
import { titled } from "../../../lib/seo.ts";
import { useWords } from "../../../words/index.ts";

export const Route = createFileRoute("/_signed-in/artifacts/")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.artifacts.title) }] }),
  loader: () => getArtifacts(),
  staleTime: 0,
  component: Artifacts,
});

function Artifacts() {
  const all = Route.useLoaderData();
  const router = useRouter();
  const t = useWords().artifacts;
  const [sure, setSure] = useState<string>();
  const ready = useReady();
  async function remove(id: string) {
    await deleteArtifact({ data: id });
    await router.invalidate();
  }
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <p className="muted readable">{t.lead}</p>
      {all.length ? (
        <ul className="files">
          {all.map(({ id, title, kind, version }) => (
            <li key={id} className="cluster between">
              <Link to="/artifacts/$id" params={{ id }}>
                {title}
              </Link>
              {sure === id ? (
                <span className="cluster small">
                  {t.sure}
                  <button className="button" onClick={() => void remove(id)}>
                    {t.yes}
                  </button>
                  <button className="button quiet" onClick={() => setSure(undefined)}>
                    {t.no}
                  </button>
                </span>
              ) : (
                <span className="cluster small">
                  <span className="muted">
                    {t.kinds[kind]}
                    {version > 1 && `, ${t.version(version)}`}
                  </span>
                  <button
                    className="button quiet"
                    disabled={!ready}
                    aria-label={t.delete(title)}
                    onClick={() => setSure(id)}
                  >
                    {t.yes}
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">{t.none}</p>
      )}
    </div>
  );
}
