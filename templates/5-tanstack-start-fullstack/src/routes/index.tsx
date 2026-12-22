import { createFileRoute, Link } from "@tanstack/react-router";
import { listTools } from "../features/catalogue/functions.ts";
import { Figures } from "../features/demo/Figures.tsx";
import { explain } from "../features/demo/functions.ts";
import { Race } from "../features/demo/Race.tsx";
import { seo } from "../lib/seo.ts";

// This page explains the template. A project of your own replaces it. AGENTS.md says how.
export const Route = createFileRoute("/")({
  loader: async () => {
    const [facts, tools] = await Promise.all([explain(), listTools()]);
    return { facts, tools };
  },
  head: ({ matches }) =>
    seo({
      matches,
      path: "/",
      title: "Full-stack React with TanStack Start",
      description:
        "Accounts, a Postgres database and pages in one project. Book a machine, watch 50 people race for one day and read the code that decides.",
    }),
  component: Home,
});

const steps = [
  {
    title: "The rules, once",
    file: "features/reservations/reservation.ts",
    text: "The form uses these rules to help the visitor. The server uses the same ones again, because a visitor can skip the form.",
    code: "rules",
  },
  {
    title: "One typed call",
    file: "features/reservations/functions.ts",
    text: "The form calls this like any other function. TypeScript knows what goes in and what comes out. There is no address to write and no API to describe. The browser never receives this code.",
    code: "call",
  },
  {
    title: "All or nothing",
    file: "features/reservations/store.server.ts",
    text: "A booking of three days is one booking and three days. If one of the days is taken, nothing is saved.",
    code: "store",
  },
  {
    title: "The database decides",
    file: "server/schema.ts",
    text: "A machine and a day together are the key, so the same day can be saved only once. No code around it can break that.",
    code: "key",
  },
] as const;

// The repository checks these against bench/nextjs-fullstack/results.json.
const versus = [
  ["JavaScript", "103 KB", "185 KB"],
  ["Requests to open it", "11", "28"],
] as const;

const places = [
  ["Your computer", "Postgres runs inside the dev server, with six sample machines", "Nothing to install or start"],
  ["Tests", "The same Postgres, new and empty for every run", "Nothing to set"],
  ["Preview", "A copy of the database that you throw away", "DATABASE_URL"],
  ["Live", "Your Postgres: Neon, Supabase, RDS or your own server", "DATABASE_URL"],
];

const proofs = [
  [
    "Nobody can cancel a booking of somebody else.",
    "nobody can cancel for somebody else, and a cancelled day is free again",
  ],
  ["Signing out also works against a stolen cookie.", "signing out ends the session on the server too"],
  ["Guessing a password stops after five tries.", "guessing a password stops after five tries"],
  ["Another website cannot make changes in your name.", "the server protects itself"],
  ["The browser runs only the scripts this server sent.", "runs on every page, in light and dark"],
  ["Visitors never see an internal error.", "a database error never reaches the browser"],
];

function Home() {
  const { facts, tools } = Route.useLoaderData();
  return (
    <>
      <section className="page poster">
        <h1>Full-stack React</h1>
        <p className="lead">
          TanStack Start, accounts and a Postgres database in one project. This page came out of it a moment ago.
        </p>
        <Figures machines={facts.machines} booked={facts.booked} />
      </section>

      <section className="page part" id="try">
        <header>
          <h2>What can it do?</h2>
          <p>
            A print studio lends its machines by the day. See what is free, make an account and book one. It all works,
            and you can cancel.
          </p>
        </header>
        <div className="machines grid">
          {tools.map((tool) => (
            <article key={tool.id}>
              <img src={`/photos/${tool.id}.webp`} alt="" width="960" height="640" loading="lazy" />
              <h3>
                <Link to="/tools/$id" params={{ id: tool.id }}>
                  {tool.name}
                </Link>
              </h3>
              <p className="muted">€{tool.day} a day</p>
            </article>
          ))}
        </div>
        <Race database={facts.database} />
      </section>

      <section className="page part" id="why">
        <header>
          <h2>Why this stack?</h2>
          <p>We built the same print studio with Next.js. Both pass the same booking tests.</p>
        </header>
        <div className="versus">
          <div>
            <div className="scroll" role="region" aria-label="This app and Next.js" tabIndex={0}>
              <table className="table">
                <thead>
                  <tr>
                    <th>The list of machines</th>
                    <th>This app</th>
                    <th>Next.js</th>
                  </tr>
                </thead>
                <tbody>
                  {versus.map(([what, here, next]) => (
                    <tr key={what}>
                      <td>{what}</td>
                      <td className="figure">{here}</td>
                      <td className="figure muted">{next}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="small muted">
              Measured on 22 December 2026 with Next.js 16.5.3 and TanStack Start 1.170.1. Every file was compressed the
              same way.
            </p>
          </div>
          <div className="stack">
            <h3>Where Next.js wins</h3>
            <p>
              It loads the pages behind the links you can see, so the next click has less to wait for. That is most of
              its extra requests. A booking and the updated page come back in one answer. This app asks for the update
              separately.
            </p>
            <p className="muted">If your team already knows Next.js, that can be worth more than 82 KB.</p>
          </div>
        </div>
      </section>

      <section className="page part" id="how">
        <header>
          <h2>How does it work?</h2>
          <p>
            Follow one booking from the form to the database. This is the code that runs, read from the project itself.
          </p>
        </header>
        <ol className="steps">
          {steps.map((step) => (
            <li key={step.code}>
              <div className="stack">
                <h3>{step.title}</h3>
                <p>{step.text}</p>
                <p className="small muted">
                  <code>{step.file}</code>
                </p>
              </div>
              <pre className="code" role="region" tabIndex={0} aria-label={step.title}>
                {facts.code[step.code]}
              </pre>
            </li>
          ))}
        </ol>
      </section>

      <section className="page part" id="grow">
        <header>
          <h2>How does it grow?</h2>
          <p>From sample data to live data with one setting. The code is the same in all four places.</p>
        </header>
        <div className="scroll" role="region" aria-label="Where the data lives" tabIndex={0}>
          <table className="table">
            <thead>
              <tr>
                <th>Where</th>
                <th>Database</th>
                <th>What you set</th>
              </tr>
            </thead>
            <tbody>
              {places.map(([where, database, setting]) => (
                <tr key={where}>
                  <td>
                    <strong>{where}</strong>
                  </td>
                  <td>{database}</td>
                  <td>{setting === "DATABASE_URL" ? <code>{setting}</code> : setting}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="page part" id="safe">
        <header>
          <h2>Is it safe?</h2>
          <p>Each line has a test that fails when it stops being true.</p>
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
              <li>Bookings, orders, member areas, internal tools</li>
              <li>Data that several people change</li>
              <li>Public pages and a private part in one project</li>
            </ul>
          </div>
          <div className="stack">
            <h3>No, for</h3>
            <ul>
              <li>A website that only shows content. Astro sends far less code</li>
              <li>A screen for an API you already have. The React app is simpler</li>
              <li>A team that knows Next.js well and is happy with it</li>
            </ul>
          </div>
        </div>
        <div className="command">
          <code>bun run new fullstack my-app --blank</code>
        </div>
        <p className="small" style={{ marginTop: "var(--space-4)" }}>
          <a href="https://website-architecture-2027.vercel.app">See all six templates</a>
        </p>
      </section>
    </>
  );
}
