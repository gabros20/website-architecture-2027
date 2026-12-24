import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { AddFiles, Uploads } from "../../../features/files/AddFiles.tsx";
import { AddLink } from "../../../features/files/AddLink.tsx";
import { deleteFile, getFiles } from "../../../features/files/functions.ts";
import { useUploads } from "../../../features/files/useUploads.ts";
import { titled } from "../../../lib/seo.ts";
import { useChange } from "../../../lib/useChange.tsx";
import { useWords } from "../../../words/index.ts";

export const Route = createFileRoute("/_signed-in/files/")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.files.title) }] }),
  loader: () => getFiles(),
  staleTime: 0,
  component: Files,
});

function Files() {
  const files = Route.useLoaderData();
  const router = useRouter();
  const t = useWords().files;
  const { uploads, add, leaveOut } = useUploads(() => void router.invalidate());
  const [sure, setSure] = useState<string>();
  const { change, off, wrong } = useChange();

  const remove = (id: string) =>
    change(async () => {
      await deleteFile({ data: id });
      leaveOut(id);
    });
  // Until it is in the list below.
  const open = uploads.filter((u) => !files.some(({ id }) => id === u.id));
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <p className="muted readable">{t.lead}</p>
      <p>
        <AddFiles add={add} />
      </p>
      <AddLink />
      <Uploads uploads={open} leaveOut={leaveOut} />
      {wrong}
      {files.length ? (
        <ul className="files">
          {files.map(({ id, name, pages, about }) => (
            <li key={id} className="cluster between">
              <Link to="/files/$id" params={{ id }}>
                {name}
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
                  <span className="muted">{about?.kind === "link" ? new URL(about.address).host : t.pages(pages)}</span>
                  <button
                    className="button quiet"
                    disabled={off}
                    aria-label={t.delete(name)}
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
        !open.length && <p className="empty">{t.none}</p>
      )}
    </div>
  );
}
