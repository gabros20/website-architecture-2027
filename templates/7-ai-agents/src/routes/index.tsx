import { createFileRoute, Link } from "@tanstack/react-router";
import { CodeBlock } from "../features/demo/CodeBlock.tsx";
import { Figures } from "../features/demo/Figures.tsx";
import { explain } from "../features/demo/functions.ts";
import { count, recording } from "../features/demo/recording.ts";
import { Plug } from "../features/demo/Plug.tsx";
import { seo } from "../lib/seo.ts";
import { useWords } from "../words/index.ts";

// This page explains the template. A project of your own replaces it. AGENTS.md says how.
export const Route = createFileRoute("/")({
  loader: () => explain(),
  head: ({ matches, match }) => {
    const { title, description } = match.context.words.home;
    return seo({ matches, match, path: "/", title, description });
  },
  component: Home,
});

const steps = [
  { code: "perform", file: "features/runs/operate.server.ts" },
  { code: "prepare", file: "features/runs/operate.server.ts" },
  { code: "tool", file: "features/mail/tools.server.ts" },
  { code: "policy", file: "features/runs/policy.ts" },
] as const;

// The repository checks these figures against bench/agent-steps/results.json, so they stay here.
const extra = { ours: 15, loop: 0.1 };
const queries = 42;
const measured = new Date("2026-12-24T12:00Z");

const parts = [
  { part: "model", set: ["ANTHROPIC_KEY", "OPENAI_KEY", "OPENROUTER_KEY", "MODEL_URL"] },
  { part: "services", set: [] },
  { part: "sandbox", set: ["SANDBOX"] },
  { part: "github", set: ["GITHUB_APP"] },
  { part: "apps", set: ["APPS"] },
] as const;

const proofs = [
  ["poison", "a poisoned page gets nothing out of the files, in one go or later in the conversation"],
  ["yes", "waits for a yes, does exactly what was asked, and only once"],
  ["rights", "a helper has no more rights than who sent it"],
  ["changed", "a tool that the service changed goes off, and forgets that it may run without a question"],
  ["frame", "a page that was made to steal gets nothing out"],
  ["budget", "all helpers of a plan share one budget"],
] as const;

function Home() {
  const { code, over } = Route.useLoaderData();
  const words = useWords();
  const t = words.home;
  const ms = (n: number) => `${new Intl.NumberFormat(words.intl).format(n)} ms`;
  return (
    <>
      <section className="page poster">
        <h1>{t.name}</h1>
        <p className="lead">{t.lead}</p>
        <a className="stones" data-step="7" href={t.use.index}>
          {t.use.all}
        </a>
        <Figures
          facts={[
            [t.figures.over, `${over} s`],
            [t.figures.step, ms(extra.ours)],
          ]}
        />
      </section>

      <section className="page part" id="try">
        <header>
          <h2>{t.what.heading}</h2>
          <div className="stack">
            <p>{t.what.text}</p>
            <p>
              <Link className="button main" to="/chat">
                {t.what.open}
              </Link>
            </p>
          </div>
        </header>
        <div className="proofs">
          {t.what.tries.map(([title, text]) => (
            <article key={title}>
              <h3 lang="en">“{title}”</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="page part" id="plug">
        <header>
          <h2>{t.plug.heading}</h2>
          <p>{t.plug.text}</p>
        </header>
        <Plug />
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
                    <th>{t.why.theirs}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{t.why.crash}</td>
                    <td className="figure">{count(recording.order.ours, "order")}</td>
                    <td className="figure muted">{count(recording.order.loop, "order")}</td>
                  </tr>
                  <tr>
                    <td>{t.why.step}</td>
                    <td className="figure">{ms(extra.ours)}</td>
                    <td className="figure muted">{ms(extra.loop)}</td>
                  </tr>
                  <tr>
                    <td>{t.why.waits}</td>
                    <td>{t.why.days}</td>
                    <td className="muted">{t.why.store}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="small muted">
              {t.why.measured(measured.toLocaleDateString(words.intl, { dateStyle: "long", timeZone: "UTC" }), queries)}
            </p>
          </div>
          <div className="stack">
            <h3>{t.why.wins}</h3>
            <p>{t.why.winsText}</p>
            <p className="muted">{t.why.worth}</p>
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
                <th>{t.grow.can}</th>
                <th>{t.grow.how}</th>
                <th>{t.grow.set}</th>
              </tr>
            </thead>
            <tbody>
              {parts.map(({ part, set }) => (
                <tr key={part}>
                  <td>
                    <strong>{t.grow.parts[part][0]}</strong>
                  </td>
                  <td>{t.grow.parts[part][1]}</td>
                  <td>
                    {set.length ? (
                      <span className="cluster small">
                        {set.map((name) => (
                          <code key={name}>{name}</code>
                        ))}
                      </span>
                    ) : (
                      t.grow.nothing
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p style={{ marginTop: "var(--space-8)" }}>{t.grow.more}</p>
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
          <code>bun run new ai-agents my-assistant --blank</code>
        </div>
        <p className="small" style={{ marginTop: "var(--space-4)" }}>
          <a href={t.use.index}>{t.use.all}</a>
        </p>
      </section>
    </>
  );
}
