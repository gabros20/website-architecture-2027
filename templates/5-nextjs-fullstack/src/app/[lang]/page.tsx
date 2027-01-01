import { listTools } from "../../features/catalogue/read.server.ts";
import { code } from "../../features/demo/code.server.ts";
import { CodeBlock } from "../../features/demo/CodeBlock.tsx";
import { Figures } from "../../features/demo/Figures.tsx";
import { Race } from "../../features/demo/Race.tsx";
import { explain } from "../../features/demo/read.server.ts";
import { Link } from "../../lib/Link.tsx";
import { seo } from "../../lib/seo.ts";
import { machine } from "../../features/catalogue/machine.ts";
import { getLocale, getWords, money } from "../../words/index.ts";

// This page explains the template. A project of your own replaces it. AGENTS.md says how.
export async function generateMetadata() {
  const { title, description } = (await getWords()).home;
  return seo({ path: "/", title, description });
}

const steps = [
  { code: "read", file: "features/reservations/read.server.ts" },
  { code: "call", file: "features/reservations/actions.ts" },
  { code: "store", file: "features/reservations/store.server.ts" },
  { code: "key", file: "features/reservations/tables.server.ts" },
] as const;

// The repository checks these three figures against bench/nextjs-fullstack/results.json, so they stay here.
const versus = [
  ["JavaScript", "186 KB", "106 KB"],
  ["requests", "29", "12"],
] as const;
const more = { en: "about 79 KB", hu: "nagyjából 79 KB" };

const places = ["computer", "tests", "preview", "live"] as const;

const proofs = [
  ["cancel", "nobody can cancel for somebody else, and a cancelled day is free again"],
  ["signOut", "signing out ends the session on the server too"],
  ["guess", "guessing a password stops after five tries"],
  ["crossSite", "another site can't call an action, and nobody can without an account"],
  ["scripts", "every page, in light and dark, with the security policy on"],
  ["errors", "a database error never reaches the browser"],
] as const;

export default async function Home() {
  const [facts, tools, locale, words] = await Promise.all([explain(), listTools(), getLocale(), getWords()]);
  // The browser gets plain sentences: a function in the words stays on the server.
  const { live, ...race } = words.home.race;
  const t = words.home;
  const settings = {
    computer: t.grow.nothingToInstall,
    tests: t.grow.nothingToSet,
    preview: <code>DATABASE_URL</code>,
    live: <code>DATABASE_URL</code>,
  };
  return (
    <>
      <section className="page poster">
        <h1>Full-stack Next.js</h1>
        <p className="lead">{t.lead}</p>
        <a className="stones" data-step="5b" href={t.use.index}>
          {t.use.all}
        </a>
        <Figures t={t.figures} machines={facts.machines} booked={facts.booked} />
      </section>

      <section className="page part" id="try">
        <header>
          <h2>{t.what.heading}</h2>
          <p>{t.what.text}</p>
        </header>
        <div className="machines grid">
          {tools
            .map((row) => machine(words, row))
            .map((tool) => (
              <article key={tool.id}>
                <img src={`/photos/${tool.id}.webp`} alt="" width="960" height="640" loading="lazy" />
                <h3>
                  <Link href={`/tools/${tool.id}`}>{tool.name}</Link>
                </h3>
                <p className="muted">{words.tool.perDay(money(words, tool.day))}</p>
              </article>
            ))}
        </div>
        <Race t={race} live={live(facts.embedded)} />
      </section>

      <section className="page part" id="why">
        <header>
          <h2>{t.why.heading}</h2>
          <p>{t.why.text}</p>
        </header>
        <div className="versus">
          <div>
            <div className="scroll" role="region" aria-label={t.why.table} tabIndex={0}>
              <table className="table">
                <thead>
                  <tr>
                    <th>{t.why.list}</th>
                    <th>{t.why.ours}</th>
                    <th>TanStack Start</th>
                  </tr>
                </thead>
                <tbody>
                  {versus.map(([what, here, there]) => (
                    <tr key={what}>
                      <td>{what === "requests" ? t.why.requests : what}</td>
                      <td className="figure">{here}</td>
                      <td className="figure muted">{there}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="small muted">{t.why.measured}</p>
          </div>
          <div className="stack">
            <h3>{t.why.wins}</h3>
            <p>{t.why.winsText}</p>
            <p className="muted">{t.why.worth(more[locale])}</p>
          </div>
        </div>
      </section>

      <section className="page part" id="how">
        <header>
          <h2>{t.how.heading}</h2>
          <p>{t.how.text}</p>
        </header>
        <ol className="steps">
          {steps.map((step) => (
            <li key={step.code}>
              <div className="stack">
                <h3>{t.how[step.code].title}</h3>
                <p>{t.how[step.code].text}</p>
                <p className="small muted">
                  <code>{step.file}</code>
                </p>
              </div>
              <CodeBlock label={t.how[step.code].title} source={code[step.code]} />
            </li>
          ))}
        </ol>
      </section>

      <section className="page part" id="grow">
        <header>
          <h2>{t.grow.heading}</h2>
          <p>{t.grow.text}</p>
        </header>
        <div className="scroll" role="region" aria-label={t.grow.table} tabIndex={0}>
          <table className="table">
            <thead>
              <tr>
                <th>{t.grow.where}</th>
                <th>{t.grow.database}</th>
                <th>{t.grow.set}</th>
              </tr>
            </thead>
            <tbody>
              {places.map((place) => (
                <tr key={place}>
                  <td>
                    <strong>{t.grow.places[place][0]}</strong>
                  </td>
                  <td>{t.grow.places[place][1]}</td>
                  <td>{settings[place]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="page part" id="safe">
        <header>
          <h2>{t.safe.heading}</h2>
          <p>{t.safe.text}</p>
        </header>
        <div className="proofs">
          {proofs.map(([claim, name]) => (
            <article key={claim}>
              <h3>{t.safe[claim]}</h3>
              <p className="small muted">
                {t.safe.test}: <span lang="en">{name}</span>
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="page part" id="use">
        <header>
          <h2>{t.use.heading}</h2>
        </header>
        <div className="choice">
          <div className="stack">
            <h3>{t.use.yes}</h3>
            <ul>
              {t.use.yesList.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <div className="stack">
            <h3>{t.use.no}</h3>
            <ul>
              {t.use.noList.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
        <div className="command">
          <code>bun run new nextjs my-app --blank</code>
        </div>
        <p className="small" style={{ marginTop: "var(--space-4)" }}>
          <a href={t.use.index}>{t.use.all}</a>
        </p>
      </section>
    </>
  );
}
