import { createFileRoute, Link } from "@tanstack/react-router";
import { code } from "../features/demo/code.ts";
import { Figures } from "../features/demo/Figures.tsx";
import { TwoLists } from "../features/demo/TwoLists.tsx";
import { Mark } from "../lib/Mark.tsx";

// This page explains the template. A project of your own replaces it. AGENTS.md says how.
export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "React app behind a login" }] }),
  component: Home,
});

// The repository checks these against bench/data-link/results.json.
const links = [
  ["fetch and a schema", "5.6 KB", "Any API, in any language", true],
  ["tRPC", "10.5 KB", "A server in TypeScript, in the same project"],
  ["oRPC", "11.7 KB", "A server in TypeScript, in the same project"],
  ["Effect", "52.7 KB", "A server written with Effect"],
] as const;

const steps = [
  {
    title: "Say what the answer looks like",
    file: "features/loans/loans.ts",
    text: "One schema describes a loan. TypeScript takes its types from it, so they are written once.",
    code: code.schema,
  },
  {
    title: "Check every answer",
    file: "lib/http.ts",
    text: "One function talks to the API. It compares each answer with the schema. When the backend changes a field, you get an error here and not an empty cell on a screen.",
    code: code.http,
  },
  {
    title: "Load before the page opens",
    file: "routes/_staff/loans.tsx",
    text: "The route loads its data when you point at the link. The filter and the search are part of the address, so a colleague sees the same list when you send it.",
    code: code.route,
  },
  {
    title: "Show first, undo on a no",
    file: "features/loans/api.ts",
    text: "The list changes at once. If the server refuses, only that row goes back. This is the code behind the second list above.",
    code: code.change,
  },
];

const places = [
  ["Your computer", "The sample API, in the dev server", "Nothing"],
  ["Tests", "The sample API, new for every test", "Nothing"],
  ["Preview or demo", "The sample API, inside the browser", "VITE_SAMPLE_DATA=true"],
  ["Live", "Your API", "config.hosting.api"],
] as const;

const proofs = [
  ["A login link cannot send you to another website.", "never sends a visitor to another site after the login"],
  ["Data with the wrong shape never reaches a screen.", "refuses data that does not fit"],
  [
    "A refused change is undone, and only that one.",
    "two quick returns do not disturb each other, also when one is refused",
  ],
  ["Without a login you see the login page.", "signs in and lands on the page that was asked for"],
  ["The browser runs only the scripts of this app.", "every page in light and dark, with the security policy on"],
  ["A broken address shows the normal list.", "a broken address falls back to the default view"],
];

function Home() {
  return (
    <>
      <a className="skip" href="#main">
        Skip to the content
      </a>
      <header className="page bar">
        <Link className="brand" to="/">
          <Mark />
          React app
        </Link>
        <nav aria-label="Main">
          <Link to="/loans">Open the app</Link>
        </nav>
      </header>
      <main id="main" tabIndex={-1}>
        <section className="page poster">
          <h1>React app</h1>
          <p className="lead">Runs in the browser, behind a login, on an API you already have.</p>
          <Figures />
        </section>

        <section className="page part" id="try">
          <header>
            <h2>What can it do?</h2>
            <p>
              A print studio lends its machines. The people at the desk see what is out, what is late and take machines
              back. They do it all day, so every click has to feel instant.
            </p>
          </header>
          <TwoLists />
          <div className="command">
            <p>The whole app is here too, with a login, filters, a form and sample data that is only yours.</p>
            <Link className="button" to="/loans">
              Open the app
            </Link>
          </div>
        </section>

        <section className="page part" id="why">
          <header>
            <h2>Why this stack?</h2>
            <p>The API exists already, so this project has no server. The question left is how to talk to it.</p>
          </header>
          <div className="versus">
            <div>
              <div className="scroll" role="region" aria-label="Ways to talk to a server" tabIndex={0}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Way</th>
                      <th>JavaScript</th>
                      <th>Works with</th>
                    </tr>
                  </thead>
                  <tbody>
                    {links.map(([way, size, works, ours]) => (
                      <tr key={way}>
                        <td>
                          {ours ? <strong>{way}</strong> : way}
                          {ours && <span className="small muted"> this app</span>}
                        </td>
                        <td className={ours ? "figure" : "figure muted"}>{size}</td>
                        <td>{works}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="small muted">
                Measured on 22 December 2026. The same two calls and one form check, minified and compressed.
              </p>
            </div>
            <div className="stack">
              <h3>Where the others win</h3>
              <p>
                With tRPC and oRPC you do not describe the answers in the browser. The types come from the server code.
                That is less to write when the server is yours and in TypeScript.
              </p>
              <p className="muted">
                If that is your case, look at the full-stack template first. It brings the server.
              </p>
            </div>
          </div>
        </section>

        <section className="page part" id="how">
          <header>
            <h2>How does it work?</h2>
            <p>
              Follow one loan from the API to the screen and back. This is the code that runs, read from the project.
            </p>
          </header>
          <ol className="steps">
            {steps.map((step) => (
              <li key={step.file}>
                <div className="stack">
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                  <p className="small muted">
                    <code>{step.file}</code>
                  </p>
                </div>
                <pre className="code" role="region" tabIndex={0} aria-label={step.title}>
                  {step.code}
                </pre>
              </li>
            ))}
          </ol>
        </section>

        <section className="page part" id="grow">
          <header>
            <h2>How does it grow?</h2>
            <p>
              Start before the backend is ready. The sample API stands in for the real one, and the same test checks the
              answers of both.
            </p>
          </header>
          <div className="scroll" role="region" aria-label="Where the data comes from" tabIndex={0}>
            <table className="table">
              <thead>
                <tr>
                  <th>Where</th>
                  <th>Data</th>
                  <th>What you set</th>
                </tr>
              </thead>
              <tbody>
                {places.map(([where, data, setting]) => (
                  <tr key={where}>
                    <td>
                      <strong>{where}</strong>
                    </td>
                    <td>{data}</td>
                    <td>{setting === "Nothing" ? setting : <code>{setting}</code>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="page part" id="safe">
          <header>
            <h2>Is it safe?</h2>
            <p>
              The API has to check every request, because anyone can change what runs in their browser. This is what the
              app does on its side. Each line has a test.
            </p>
          </header>
          <div className="proofs">
            {proofs.map(([claim, name]) => (
              <article key={claim}>
                <h3>{claim}</h3>
                <p className="small muted">Test: {name}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="page part" id="use">
          <header>
            <h2>Should I use it?</h2>
          </header>
          <div className="choice">
            <div className="stack">
              <h3>Yes, for</h3>
              <ul>
                <li>Dashboards, admin screens, internal tools</li>
                <li>A new face for an API that already works</li>
                <li>Screens that people use for hours</li>
              </ul>
            </div>
            <div className="stack">
              <h3>No, for</h3>
              <ul>
                <li>Pages that search engines should read. This page is empty until JavaScript runs</li>
                <li>A project where the data is yours too. Full-stack React brings the database</li>
                <li>A website with a few interactive parts. Astro with React islands sends less</li>
              </ul>
            </div>
          </div>
          <div className="command">
            <code>bun run new react-spa my-app --blank</code>
          </div>
          <p className="small" style={{ marginTop: "var(--space-4)" }}>
            <a href="https://website-architecture-2027.vercel.app">See all six templates</a>
          </p>
        </section>
      </main>
      <footer className="page section small muted">
        <p>The print studio is sample content. Replace the words, the data and the tokens.</p>
      </footer>
    </>
  );
}
