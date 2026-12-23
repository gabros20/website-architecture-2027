import { useState } from "react";
import { useReady } from "../../lib/ready.ts";
import { problem, useWords } from "../../words/index.ts";
import { race } from "./functions.ts";
import type { Run } from "./race.server.ts";

const people = Array.from({ length: 50 }, (_, i) => i);

function Crowd({ title, text, run }: { title: string; text: string; run: Run | undefined }) {
  const { race: t } = useWords().home;
  const winners = run?.won.filter(Boolean).length ?? 0;
  return (
    <article className="stack">
      <h3>{title}</h3>
      <p className="muted">{text}</p>
      <div className="crowd" aria-hidden="true">
        {people.map((i) => (
          <i key={i} className={run ? (run.won[i] ? "won" : "lost") : ""} style={{ transitionDelay: `${i * 12}ms` }} />
        ))}
      </div>
      <p className="outcome">
        {run ? (
          <>
            <strong className="figure">{winners}</strong> {t.got}
            {t.took(run.ms)}
          </>
        ) : (
          t.waiting
        )}
      </p>
    </article>
  );
}

export function Race({ embedded }: { embedded: boolean }) {
  const words = useWords();
  const t = words.home.race;
  const ready = useReady();
  const [state, setState] = useState<{ runs?: Awaited<ReturnType<typeof race>>; busy?: true; error?: string }>({});

  async function start() {
    setState({ busy: true });
    try {
      setState({ runs: await race() });
    } catch (error) {
      setState({ error: problem(words, error) });
    }
  }

  return (
    <div className="race">
      <div className="race-head">
        <div className="stack">
          <h3>{t.heading}</h3>
          <p>{t.text}</p>
        </div>
        <button className="button main" disabled={!ready || state.busy} onClick={() => void start()}>
          {state.runs ? t.again : t.start}
        </button>
      </div>
      {state.error && (
        <p className="notice danger" role="alert">
          {state.error}
        </p>
      )}
      <div className="two-columns" aria-live="polite">
        <Crowd title={t.checked.title} text={t.checked.text} run={state.runs?.checked} />
        <Crowd title={t.keyed.title} text={t.keyed.text} run={state.runs?.keyed} />
      </div>
      <p className="small muted">{t.live(embedded)}</p>
    </div>
  );
}
