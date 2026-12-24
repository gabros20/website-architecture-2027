import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { deleteArtifact, getArtifacts } from "../../../features/artifacts/functions.ts";
import { titled } from "../../../lib/seo.ts";
import { useChange } from "../../../lib/useChange.tsx";
import { useWords } from "../../../words/index.ts";

export const Route = createFileRoute("/_signed-in/artifacts/")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.artifacts.title) }] }),
  loader: () => getArtifacts(),
  staleTime: 0,
  component: Artifacts,
});

function Artifacts() {
  const all = Route.useLoaderData();
  const t = useWords().artifacts;
  const [sure, setSure] = useState<string>();
  const { change, off, wrong } = useChange();
  const remove = (id: string) => change(() => deleteArtifact({ data: id }));
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <p className="muted readable">{t.lead}</p>
      {wrong}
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
                  <button className="button" disabled={off} onClick={() => void remove(id)}>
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
                    disabled={off}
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
