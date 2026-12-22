// The booklet planner of 1-vite-vanilla, written with React. The arithmetic is the template's own file.
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { address, parse, sheetOf, sheets, type Side } from "../../templates/1-vite-vanilla/src/lib/booklet.ts";

const on = (...names: (string | false)[]) => names.filter(Boolean).join(" ");

function SideOfSheet({ side: [left, right], name }: { side: Side; name: string }) {
  return (
    <svg viewBox="0 0 297 210" role="img" aria-label={`${name}: ${left ?? "empty"} and ${right ?? "empty"}`}>
      {[left, right].map((n, i) => [
        <rect key={`r${i}`} x={i * 148.5} width="148.5" height="210" className={n === null ? "none" : ""} />,
        <text key={`t${i}`} x={i * 148.5 + 74.25} y="105" dy=".35em">
          {n ?? "empty"}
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
  const spread = open === 0 ? "The cover" : open === leaves ? "The back" : `Pages ${2 * open} and ${2 * open + 1}`;
  useEffect(() => history.replaceState(null, "", address({ pages, paper }) + location.hash), [pages, paper]);

  const face = (side: string, n: number) => (
    <div className={on("face", side, sheetOf(n, pages) === picked && "picked")}>{n <= pages ? n : ""}</div>
  );
  return (
    <>
      <form className="choices" onSubmit={(e) => e.preventDefault()}>
        <div className="field">
          <label htmlFor="pages">
            Pages <output className="figure">{pages}</output>
          </label>
          <input id="pages" type="range" min="4" max="64" value={pages} onChange={(e) => setBooklet({ pages: Number(e.target.value), paper })} />
        </div>
        <div className="field">
          <label htmlFor="open">
            Turn the pages <span className="muted" role="status">{spread}</span>
          </label>
          <input id="open" type="range" min="0" max={leaves} value={open} aria-valuetext={spread} onChange={(e) => setOpen(Number(e.target.value))} />
        </div>
        <div className="field">
          <label htmlFor="paper">Paper</label>
          <select className="input" id="paper" value={paper} onChange={(e) => setBooklet({ pages, paper: e.target.value === "a3" ? "a3" : "a4" })}>
            <option value="a4">A4, folds to A5</option>
            <option value="a3">A3, folds to A4</option>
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
          ["sheets of paper", all.length],
          ["pages stay empty", all.length * 4 - pages],
          ["is the size of a page", paper === "a4" ? "A5" : "A4"],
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
              Sheet {i + 1}
            </button>
            <SideOfSheet side={sheet.front} name={`Sheet ${i + 1}, front`} />
            <SideOfSheet side={sheet.back} name={`Sheet ${i + 1}, back`} />
          </li>
        ))}
      </ol>
      <div className="cluster">
        <button className="button main" onClick={() => print()}>
          Print the sheets
        </button>
        <span className="small muted">Both sides, turn on the short edge. Then fold them into each other.</span>
      </div>
    </>
  );
}

createRoot(document.querySelector("site-booklet")!).render(<Booklet />);
