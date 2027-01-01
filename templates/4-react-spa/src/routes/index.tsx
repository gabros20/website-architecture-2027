import { createFileRoute, Link } from "@tanstack/react-router";
import { CodeBlock } from "../features/demo/CodeBlock.tsx";
import { code } from "../features/demo/code.ts";
import { Figures } from "../features/demo/Figures.tsx";
import { TwoLists } from "../features/demo/TwoLists.tsx";
import { demoNow, useDemo } from "../features/demo/words.ts";
import { LanguageSwitch } from "../lib/LanguageSwitch.tsx";
import { Mark } from "../lib/Mark.tsx";
import { useLang, useWords } from "../words/index.ts";

// This page explains the template. A project of your own replaces it. AGENTS.md says how.
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [{ title: demoNow().title }, { name: "description", content: demoNow().description }],
  }),
  component: Home,
});

// The repository checks these against bench/data-link/results.json.
const links = [
  ["fetch", "5.6 KB", "anyApi", true],
  ["tRPC", "10.5 KB", "typescript"],
  ["oRPC", "11.7 KB", "typescript"],
  ["Effect", "52.7 KB", "effect"],
] as const;

const steps = [
  ["schema", "features/loans/loans.ts", code.schema],
  ["check", "lib/http.ts", code.http],
  ["load", "routes/_signed-in/loans.tsx", code.route],
  ["undo", "features/loans/api.ts", code.change],
] as const;

const places = [
  ["computer", null],
  ["tests", null],
  ["preview", "VITE_SAMPLE_DATA=true"],
  ["live", "config.hosting.api"],
] as const;

// The names of the tests are code, so they stay as they are in every language.
const proofs = [
  ["redirect", "never sends a visitor to another site after the login"],
  ["shape", "refuses data that does not fit"],
  ["undo", "two quick returns do not disturb each other, also when one is refused"],
  ["login", "the login leads to the page that was asked for, in its language"],
  ["policy", "every page, in light and dark, with the security policy on"],
  ["address", "a broken address falls back to the default view"],
] as const;

function Home() {
  const words = useDemo();
  const app = useWords();
  const lang = useLang();
  const { what, why, how, grow, safe, use } = words;
  return (
    <>
      <a className="skip" href="#main">
        {app.skip}
      </a>
      <header className="page bar">
        <Link className="brand" to="/">
          <Mark />
          {words.brand}
        </Link>
        <nav aria-label={app.menu}>
          <Link to="/loans">{words.openApp}</Link>
        </nav>
        <LanguageSwitch />
      </header>
      <main id="main" tabIndex={-1}>
        <section className="page poster">
          <h1>{words.brand}</h1>
          <p className="lead">{words.lead}</p>
          <a className="stones" data-step="4" href={use.allAt}>
            {use.all}
          </a>
          <Figures />
        </section>

        <section className="page part" id="try">
          <header>
            <h2>{what.title}</h2>
            <p>{what.text}</p>
          </header>
          <TwoLists />
          <div className="command">
            <p>{what.whole}</p>
            <Link className="button" to="/loans">
              {words.openApp}
            </Link>
          </div>
        </section>

        <section className="page part" id="why">
          <header>
            <h2>{why.title}</h2>
            <p>{why.text}</p>
          </header>
          <div className="versus">
            <div>
              <div className="scroll" role="region" aria-label={why.table} tabIndex={0}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>{why.way}</th>
                      <th>JavaScript</th>
                      <th>{why.worksWith}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {links.map(([way, size, works, ours]) => (
                      <tr key={way}>
                        <td>
                          {ours ? <strong>{why.fetch}</strong> : way}
                          {ours && <span className="small muted"> {why.ours}</span>}
                        </td>
                        <td className={ours ? "figure" : "figure muted"}>
                          {lang === "hu" ? size.replace(".", ",") : size}
                        </td>
                        <td>{why[works]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="small muted">{why.measured}</p>
            </div>
            <div className="stack">
              <h3>{why.others}</h3>
              <p>{why.othersText}</p>
              <p className="muted">{why.othersThen}</p>
            </div>
          </div>
        </section>

        <section className="page part" id="how">
          <header>
            <h2>{how.title}</h2>
            <p>{how.text}</p>
          </header>
          <ol className="steps">
            {steps.map(([step, file, source]) => (
              <li key={file}>
                <div className="stack">
                  <h3>{how[step].title}</h3>
                  <p>{how[step].text}</p>
                  <p className="small muted">
                    <code>{file}</code>
                  </p>
                </div>
                <CodeBlock label={how[step].title} source={source} />
              </li>
            ))}
          </ol>
        </section>

        <section className="page part" id="grow">
          <header>
            <h2>{grow.title}</h2>
            <p>{grow.text}</p>
          </header>
          <div className="scroll" role="region" aria-label={grow.table} tabIndex={0}>
            <table className="table">
              <thead>
                <tr>
                  <th>{grow.where}</th>
                  <th>{grow.data}</th>
                  <th>{grow.set}</th>
                </tr>
              </thead>
              <tbody>
                {places.map(([place, setting]) => {
                  const [where, data] = grow[place];
                  return (
                    <tr key={place}>
                      <td>
                        <strong>{where}</strong>
                      </td>
                      <td>{data}</td>
                      <td>{setting ? <code>{setting}</code> : grow.nothing}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="page part" id="safe">
          <header>
            <h2>{safe.title}</h2>
            <p>{safe.text}</p>
          </header>
          <div className="proofs">
            {proofs.map(([claim, name]) => (
              <article key={claim}>
                <h3>{safe.claims[claim]}</h3>
                <p className="small muted">
                  {safe.test} <span lang="en">{name}</span>
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="page part" id="use">
          <header>
            <h2>{use.title}</h2>
          </header>
          <div className="choice">
            {[[use.yes, use.good] as const, [use.no, use.bad] as const].map(([title, lines]) => (
              <div className="stack" key={title}>
                <h3>{title}</h3>
                <ul>
                  {lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="command">
            <code>bun run new react-spa my-app --blank</code>
          </div>
          <p className="small" style={{ marginTop: "var(--space-4)" }}>
            <a href={use.allAt}>{use.all}</a>
          </p>
        </section>
      </main>
      <footer className="page section small muted">
        <p>{words.footer}</p>
      </footer>
    </>
  );
}
