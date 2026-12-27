"use client";

import { useState } from "react";
import { lost } from "../../lib/lost.ts";
import { useReady } from "../../lib/ready.ts";
import { useProblem } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { race } from "./actions.ts";
import type { Run } from "./race.server.ts";

type Sentences = Omit<Words["home"]["race"], "live">;

const people = Array.from({ length: 50 }, (_, i) => i);

function Crowd({ t, title, text, run }: { t: Sentences; title: string; text: string; run: Run | undefined }) {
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
            {t.took.replace("{ms}", String(run.ms))}
          </>
        ) : (
          t.waiting
        )}
      </p>
    </article>
  );
}

export function Race({ t, live }: { t: Sentences; live: string }) {
  const say = useProblem();
  const ready = useReady();
  const [state, setState] = useState<{ runs?: Awaited<ReturnType<typeof race>>; busy?: true; error?: string }>({});

  async function start() {
    setState({ busy: true });
    const runs = await race().catch(lost);
    setState(runs === "failed" ? { error: runs } : { runs });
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
          {say(state.error)}
        </p>
      )}
      <div className="two-columns" aria-live="polite">
        <Crowd t={t} title={t.checked.title} text={t.checked.text} run={state.runs?.checked} />
        <Crowd t={t} title={t.keyed.title} text={t.keyed.text} run={state.runs?.keyed} />
      </div>
      <p className="small muted">{live}</p>
    </div>
  );
}
