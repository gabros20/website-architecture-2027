import { useId, useState } from "react";
import { problem, useWords } from "../../words/index.ts";
import { decideCall } from "../chat/functions.ts";
import type { Part } from "../chat/part.ts";
import { RULE_DAYS } from "./policy.ts";

interface ApprovalProps {
  run: string;
  part: Part & { type: "ask" };
  /** Nothing else is open: the answer goes on. */
  goOn: () => void;
}

/** Asks the person about one exact call. They see all of its input, as our code wrote it down. */
export function Approval({ run, part, goOn }: ApprovalProps) {
  const words = useWords();
  const t = words.chat;
  const id = useId();
  const [state, setState] = useState<"open" | "sending" | "decided">("open");
  const [failed, setFailed] = useState<string | null>(null);
  const [always, setAlways] = useState(false);

  async function decide(yes: boolean) {
    setState("sending");
    setFailed(null);
    try {
      const goes = await decideCall({ data: { run, call: part.id, yes, always: yes && always } });
      setState("decided");
      if (goes) goOn();
    } catch (error) {
      setFailed(error instanceof Error ? error.message : "failed");
      setState("open");
    }
  }
  return (
    <section className="card stack approval" aria-labelledby={id}>
      <h3 id={id}>
        {t.asks.title} <span className="muted">{t.tools[part.name] ?? part.name}</span>
      </h3>
      <dl className="stack">
        {part.fields.map(([name, value]) => (
          <div key={name}>
            <dt className="small muted">{t.fields[name] ?? name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {failed && (
        <p className="notice danger" role="alert">
          {problem(words, failed)}
        </p>
      )}
      {state === "decided" ? (
        <p className="small muted">{t.asks.decided}</p>
      ) : (
        <>
          {!part.each && (
            <label className="cluster small">
              <input type="checkbox" checked={always} onChange={(event) => setAlways(event.target.checked)} />
              {t.asks.always(RULE_DAYS)}
            </label>
          )}
          <div className="cluster">
            <button className="button main" disabled={state === "sending"} onClick={() => void decide(true)}>
              {t.asks.yes}
            </button>
            <button className="button" disabled={state === "sending"} onClick={() => void decide(false)}>
              {t.asks.no}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
