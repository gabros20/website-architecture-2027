import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useReady } from "../../lib/ready.ts";
import { problem, useWords } from "../../words/index.ts";
import { Markdown } from "../chat/Markdown.tsx";
import { csv, tableOf, type Chart, type Made, type Table } from "./artifact.ts";
import { ChartView, DataTable } from "./Chart.tsx";
import { locked } from "./frame.ts";
import { getArtifact } from "./functions.ts";

type Shown = Made & { content: string };

/** One made thing. Text and data become our own elements. A page runs in a frame without any rights. */
export function View({ made: { id, kind, title, version, content } }: { made: Shown }) {
  if (kind === "page")
    return (
      <iframe
        key={version}
        className="preview"
        title={title}
        sandbox="allow-scripts"
        src={`/api/artifacts/${id}?version=${version}`}
      />
    );
  if (kind === "text")
    return (
      <div className="answer stack">
        <Markdown text={content} />
      </div>
    );
  if (kind === "chart") return <ChartView chart={JSON.parse(content) as Chart} title={title} />;
  return <DataTable table={JSON.parse(content) as Table} label={title} />;
}

/** What it is as a file: Markdown, a table for a spreadsheet, or a page. */
function fileOf({ kind, content }: Shown): [ending: string, type: string, text: string] {
  if (kind === "text") return ["md", "text/markdown", content];
  if (kind === "page") return ["html", "text/html", locked(content)];
  const table = kind === "chart" ? tableOf(JSON.parse(content) as Chart) : (JSON.parse(content) as Table);
  // The sign in front tells Excel that it is UTF-8.
  return ["csv", "text/csv", `\uFEFF${csv(table)}`];
}

export function Download({ made }: { made: Shown }) {
  const t = useWords().artifacts;
  function load() {
    const [ending, type, text] = fileOf(made);
    const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${made.title.replace(/[^\p{L}\p{N} ._-]/gu, "").trim() || "artifact"}.${ending}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  return (
    <button className="button" disabled={!useReady()} onClick={load}>
      {t.download}
    </button>
  );
}

/** In the conversation. Numbers show at once, a text or a page when somebody asks for it. */
export function MadeCard({ made }: { made: Made }) {
  const words = useWords();
  const t = words.artifacts;
  const { id, title, kind, version } = made;
  const [open, setOpen] = useState(kind === "chart" || kind === "table");
  const [shown, setShown] = useState<Shown>();
  const [failed, setFailed] = useState<unknown>();
  const ready = useReady();
  useEffect(() => {
    let here = true;
    if (open && !shown)
      getArtifact({ data: { id, version } }).then(
        (found) => here && setShown(found),
        (error: unknown) => here && setFailed(error),
      );
    return () => {
      here = false;
    };
  }, [open, shown, id, version]);
  return (
    <section className="card stack made" aria-label={title}>
      <div className="cluster between">
        <div className="cluster">
          <strong>{title}</strong>
          <span className="small muted">
            {t.kinds[kind]}
            {version > 1 && `, ${t.version(version)}`}
          </span>
        </div>
        <div className="cluster small">
          <button className="button quiet" disabled={!ready} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? t.hide : t.show}
          </button>
          <Link className="button" to="/artifacts/$id" params={{ id }} search={{ version }}>
            {t.open}
          </Link>
        </div>
      </div>
      {open &&
        (shown ? (
          <View made={shown} />
        ) : failed ? (
          <p className="notice">{problem(words, failed)}</p>
        ) : (
          <p className={`muted pending ${kind}`}>{t.loading}</p>
        ))}
    </section>
  );
}
