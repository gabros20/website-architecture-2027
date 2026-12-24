import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { About } from "../../../features/files/About.tsx";
import { getFile } from "../../../features/files/functions.ts";
import { titled } from "../../../lib/seo.ts";
import { z } from "../../../lib/zod.ts";
import { useWords } from "../../../words/index.ts";

// A wrong number in the address shows the beginning.
// oxlint-disable-next-line promise/valid-params
const place = z.catch(z.optional(z.int().check(z.gte(0), z.lte(1_000_000))), undefined);

/** A file as the model reads it. `at` is the passage an answer quotes, `from` the first one to show. */
export const Route = createFileRoute("/_signed-in/files/$id")({
  validateSearch: z.object({ at: place, from: place }),
  loaderDeps: ({ search }) => search,
  loader: async ({ params, deps: { at = 0, from = Math.max(0, at - 2) } }) => {
    if (!z.uuid().safeParse(params.id).success) throw notFound();
    const file = await getFile({ data: { id: params.id, from } }).catch((error: unknown) => {
      if (error instanceof Error && error.message === "noFile") throw notFound();
      throw error;
    });
    return { ...file, from };
  },
  head: ({ loaderData }) => ({ meta: [{ title: titled(loaderData?.name ?? "") }] }),
  staleTime: 0,
  component: File,
});

function File() {
  const { id, name, pages, about, passages, next, from } = Route.useLoaderData();
  const { at } = Route.useSearch();
  const t = useWords().files;
  return (
    <div className="page section stack file">
      <p className="small">
        <Link to="/files">{t.back}</Link>
      </p>
      <h1>{name}</h1>
      {about?.kind === "link" && <About about={about} />}
      {from > 0 && (
        <p>
          <Link to="/files/$id" params={{ id }} search={{ from: Math.max(0, from - 20) }}>
            {t.earlier}
          </Link>
        </p>
      )}
      {passages.map((p) => (
        <section key={p.id} className={p.place === at ? "passage card" : "passage"} aria-current={p.place === at}>
          <p className="small muted">{[pages > 1 && t.page(p.page), p.heading].filter(Boolean).join(" · ")}</p>
          <p className="written">{p.text}</p>
        </section>
      ))}
      {next !== undefined && (
        <p>
          <Link to="/files/$id" params={{ id }} search={{ from: next }}>
            {t.later}
          </Link>
        </p>
      )}
    </div>
  );
}
