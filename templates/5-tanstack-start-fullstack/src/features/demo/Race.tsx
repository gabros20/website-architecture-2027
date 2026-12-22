import { useState } from "react";
import { race } from "./functions.ts";
import type { Run } from "./race.server.ts";

const people = Array.from({ length: 50 }, (_, i) => i);

function Crowd({ title, text, run }: { title: string; text: string; run: Run | undefined }) {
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
            <strong className="figure">{winners}</strong> of 50 got the machine, in {run.ms} ms.
          </>
        ) : (
          "50 people are waiting."
        )}
      </p>
    </article>
  );
}

export function Race({ database }: { database: string }) {
  const [state, setState] = useState<{ runs?: Awaited<ReturnType<typeof race>>; busy?: true; error?: string }>({});

  async function start() {
    setState({ busy: true });
    try {
      setState({ runs: await race() });
    } catch (error) {
      setState({ error: error instanceof Error ? error.message : "That did not work." });
    }
  }

  return (
    <div className="race">
      <div className="race-head">
        <div className="stack">
          <h3>50 people want the same day</h3>
          <p>
            Press the button. The server sends 50 bookings to the database at the same moment, twice, each time with
            different code.
          </p>
        </div>
        <button className="button main" disabled={state.busy} onClick={() => void start()}>
          {state.runs ? "Run it again" : "Let them all click"}
        </button>
      </div>
      {state.error && (
        <p className="notice danger" role="alert">
          {state.error}
        </p>
      )}
      <div className="two-columns" aria-live="polite">
        <Crowd
          title="With a check in the code"
          text="Is the day free? Then save the booking. It reads right and passes a test with one person."
          run={state.runs?.checked}
        />
        <Crowd
          title="With a key in the database"
          text="Save the booking. The database refuses the second one. This is what the template does."
          run={state.runs?.keyed}
        />
      </div>
      <p className="small muted">
        This runs live on {database}, with the real tables. The test bookings are deleted right after.
      </p>
    </div>
  );
}
