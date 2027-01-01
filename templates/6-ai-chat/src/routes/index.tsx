import { createFileRoute, Link } from "@tanstack/react-router";
import { CodeBlock } from "../features/demo/CodeBlock.tsx";
import { Figures } from "../features/demo/Figures.tsx";
import { explain } from "../features/demo/functions.ts";
import { prices } from "../features/demo/plan.ts";
import { Planner } from "../features/demo/Planner.tsx";
import { KINDS } from "../features/files/kinds.ts";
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
  { code: "request", file: "features/chat/sent.server.ts" },
  { code: "money", file: "features/chat/answer.server.ts" },
  { code: "tool", file: "features/files/tools.server.ts" },
  { code: "page", file: "features/chat/useAnswer.ts" },
] as const;

// The repository checks these figures against bench/ai-chat/results.json, so they stay here.
const weights = { own: 18.8, sdk: 66.7 };
const saved = { en: "about 48\u00A0KB", hu: "nagyjából 48\u00A0KB" };

const places = ["computer", "live", "own"] as const;

const proofs = [
  ["others", "somebody else sees nothing of a conversation and can't write into it"],
  ["files", "nobody finds, reads, names or deletes the file of somebody else"],
  ["script", "what a model writes can't run and can't load anything"],
  ["links", "an address inside our own network is refused, also when a page leads there"],
  ["limit", "50 at once against a limit of 10 let exactly 10 through"],
  ["down", "a provider that is down costs nothing, one that breaks off keeps the words"],
] as const;

function Home() {
  const { code } = Route.useLoaderData();
  const { locale } = Route.useRouteContext();
  const words = useWords();
  const t = words.home;
  const kb = (n: number) => `${new Intl.NumberFormat(words.intl).format(n)} KB`;
  const { cached, input } = prices[0]!.price;
  const percent = new Intl.NumberFormat(words.intl, { style: "percent" });
  const settings = {
    computer: t.grow.nothing,
    live: (
      <>
        <code>ANTHROPIC_KEY</code>, <code>OPENAI_KEY</code>, <code>OPENROUTER_KEY</code>
      </>
    ),
    own: (
      <>
        <code>MODEL_URL</code>, <code>MODEL_NAME</code>
      </>
    ),
  };
  return (
    <>
      <section className="page poster">
        <h1>{t.name}</h1>
        <p className="lead">{t.lead}</p>
        <a className="stones" data-step="6" href={t.use.index}>
          {t.use.all}
        </a>
        <Figures
          facts={[
            [t.figures.again, percent.format(cached / input)],
            [t.figures.kinds, String(KINDS.length)],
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
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="page part" id="cost">
        <header>
          <h2>{t.plan.heading}</h2>
          <p>{t.plan.text}</p>
        </header>
        <Planner />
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
                    <td>{t.why.code}</td>
                    <td className="figure">{kb(weights.own)}</td>
                    <td className="figure muted">{kb(weights.sdk)}</td>
                  </tr>
                  <tr>
                    <td>{t.why.resume}</td>
                    <td>{t.why.postgres}</td>
                    <td className="muted">{t.why.redis}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="small muted">{t.why.measured}</p>
          </div>
          <div className="stack">
            <h3>{t.why.wins}</h3>
            <p>{t.why.winsText}</p>
            <p className="muted">{t.why.worth(saved[locale])}</p>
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
                <th>{t.grow.who}</th>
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
          <code>bun run new ai-chat my-chat --blank</code>
        </div>
        <p className="small" style={{ marginTop: "var(--space-4)" }}>
          <a href={t.use.index}>{t.use.all}</a>
        </p>
      </section>
    </>
  );
}
