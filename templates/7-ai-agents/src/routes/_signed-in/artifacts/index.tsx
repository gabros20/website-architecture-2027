import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { deleteArtifact, getArtifacts } from "../../../features/artifacts/functions.ts";
import { parts } from "../../../features/parts.ts";
import { titled } from "../../../lib/seo.ts";
import { Sure } from "../../../lib/Sure.tsx";
import { useChange } from "../../../lib/useChange.tsx";
import { useWords } from "../../../words/index.ts";

export const Route = createFileRoute("/_signed-in/artifacts/")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.artifacts.title) }] }),
  beforeLoad: () => {
    if (!parts.artifacts) throw notFound();
  },
  loader: () => getArtifacts(),
  staleTime: 0,
  component: Artifacts,
});

function Artifacts() {
  const all = Route.useLoaderData();
  const t = useWords().artifacts;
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
              <span className="cluster small">
                <Sure ask={t.sure} yes={t.yes} no={t.no} label={t.delete(title)} off={off} run={() => remove(id)}>
                  <span className="muted">
                    {t.kinds[kind]}
                    {version > 1 && `, ${t.version(version)}`}
                  </span>
                </Sure>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">{t.none}</p>
      )}
    </div>
  );
}
