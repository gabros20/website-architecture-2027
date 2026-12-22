// The booklet planner of 1-vite-vanilla, written with React. The arithmetic is the template's own file.
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { address, parse, sheetOf, sheets, type Side } from "../../templates/1-vite-vanilla/src/lib/booklet.ts";

const root = document.querySelector<HTMLElement>("site-booklet")!;
const words = JSON.parse(root.dataset.words!) as Record<string, string>;
const word = (name: string, values: Record<string, string | number> = {}) => words[name]!.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]));
const on = (...names: (string | false)[]) => names.filter(Boolean).join(" ");

function SideOfSheet({ side: [left, right], name }: { side: Side; name: string }) {
  return (
    <svg viewBox="0 0 297 210" role="img" aria-label={word("side", { name, left: left ?? word("empty"), right: right ?? word("empty") })}>
      {[left, right].map((n, i) => [
        <rect key={`r${i}`} x={i * 148.5} width="148.5" height="210" className={n === null ? "none" : ""} />,
        <text key={`t${i}`} x={i * 148.5 + 74.25} y="105" dy=".35em">
          {n ?? word("empty")}
        </text>,
      ])}
      <path d="M148.5 0v210" />
    </svg>
  );
}

function Booklet() {
  const [{ pages, paper }, setBooklet] = useState(() => parse(location.search));
  const [wantsOpen, setOpen] = useState(1);
  const [wantsPicked, setPicked] = useState(0);
  const all = sheets(pages);
  const leaves = all.length * 2;
  const open = Math.min(wantsOpen, leaves);
  const picked = Math.min(wantsPicked, all.length - 1);
  const spread = open === 0 ? word("cover") : open === leaves ? word("end") : word("spread", { left: 2 * open, right: 2 * open + 1 });
  useEffect(() => history.replaceState(null, "", address({ pages, paper }) + location.hash), [pages, paper]);

  const face = (side: string, n: number) => (
    <div className={on("face", side, sheetOf(n, pages) === picked && "picked")}>{n <= pages ? n : ""}</div>
  );
  return (
    <>
      <form className="choices" onSubmit={(e) => e.preventDefault()}>
        <div className="field">
          <label htmlFor="pages">
            {word("pages")} <output className="figure">{pages}</output>
          </label>
          <input id="pages" type="range" min="4" max="64" value={pages} onChange={(e) => setBooklet({ pages: Number(e.target.value), paper })} />
        </div>
        <div className="field">
          <label htmlFor="open">
            {word("open")} <span className="muted" role="status">{spread}</span>
          </label>
          <input id="open" type="range" min="0" max={leaves} value={open} aria-valuetext={spread} onChange={(e) => setOpen(Number(e.target.value))} />
        </div>
        <div className="field">
          <label htmlFor="paper">{word("paper")}</label>
          <select className="input" id="paper" value={paper} onChange={(e) => setBooklet({ pages, paper: e.target.value === "a3" ? "a3" : "a4" })}>
            <option value="a4">{word("a4")}</option>
            <option value="a3">{word("a3")}</option>
          </select>
        </div>
      </form>
      <div className="table-top">
        <div className={on("book", open === 0 && "closed", open === leaves && "over")} aria-hidden="true">
          {Array.from({ length: leaves }, (_, i) => (
            <div
              key={i}
              className={on("leaf", i < open && "turned")}
              style={{ "--i": i, "--from-back": leaves - i } as React.CSSProperties}
              onClick={() => setOpen(i < open ? i : i + 1)}
            >
              {face("front", 2 * i + 1)}
              {face("back", 2 * i + 2)}
            </div>
          ))}
        </div>
      </div>
      <dl className="needs">
        {[
          [word("sheets"), all.length],
          [word("blank"), all.length * 4 - pages],
          [word("size"), paper === "a4" ? "A5" : "A4"],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="figure">{value}</dd>
          </div>
        ))}
      </dl>
      <ol className="sheets">
        {all.map((sheet, i) => (
          <li key={i} className={on("sheet", paper, i === picked && "picked")}>
            <button className="button quiet" aria-pressed={i === picked} onClick={() => setPicked(i)}>
              {word("sheet", { n: i + 1 })}
            </button>
            <SideOfSheet side={sheet.front} name={word("front", { n: i + 1 })} />
            <SideOfSheet side={sheet.back} name={word("back", { n: i + 1 })} />
          </li>
        ))}
      </ol>
      <div className="cluster">
        <button className="button main" onClick={() => print()}>
          {word("print")}
        </button>
        <span className="small muted">{word("printHint")}</span>
      </div>
    </>
  );
}

createRoot(root).render(<Booklet />);
