import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { getArtifact } from "../../../features/artifacts/functions.ts";
import { Download, View } from "../../../features/artifacts/View.tsx";
import { parts } from "../../../features/parts.ts";
import { titled } from "../../../lib/seo.ts";
import { z } from "../../../lib/zod.ts";
import { useWords } from "../../../words/index.ts";

export const Route = createFileRoute("/_signed-in/artifacts/$id")({
  // Without a number, or with a wrong one, the newest.
  validateSearch: ({ version }): { version?: number } =>
    typeof version === "number" && version > 0 && version <= 1_000_000 ? { version: Math.floor(version) } : {},
  loaderDeps: ({ search }) => search,
  beforeLoad: () => {
    if (!parts.artifacts) throw notFound();
  },
  loader: async ({ params: { id }, deps: { version } }) => {
    if (!z.uuid().safeParse(id).success) throw notFound();
    return getArtifact({ data: { id, version } }).catch((error: unknown) => {
      if (error instanceof Error && error.message === "noArtifact") throw notFound();
      throw error;
    });
  },
  head: ({ loaderData }) => ({ meta: [{ title: titled(loaderData?.title ?? "") }] }),
  staleTime: 0,
  component: Artifact,
});

function Artifact() {
  const made = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const t = useWords().artifacts;
  return (
    <div className="page section stack">
      <p className="small">
        <Link to="/artifacts">{t.back}</Link>
      </p>
      <h1 className="made-title">{made.title}</h1>
      <div className="cluster">
        {made.newest > 1 && (
          <label className="cluster small">
            {t.versions}
            <select
              className="input"
              value={made.version}
              onChange={(event) => void navigate({ search: { version: Number(event.target.value) } })}
            >
              {Array.from({ length: made.newest }, (_, i) => made.newest - i).map((n) => (
                <option key={n} value={n}>
                  {n === made.newest ? t.newest(n) : n}
                </option>
              ))}
            </select>
          </label>
        )}
        <Download made={made} />
        {made.threadId && (
          <Link className="button quiet" to="/chat/$id" params={{ id: made.threadId }}>
            {t.conversation}
          </Link>
        )}
      </div>
      {made.kind === "page" && <p className="small muted">{t.alone}</p>}
      <View made={made} />
    </div>
  );
}
