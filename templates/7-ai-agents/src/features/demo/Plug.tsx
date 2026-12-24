import { useId, useState } from "react";
import { useWords } from "../../words/index.ts";
import { count, moments, recording, type Moment } from "./recording.ts";

/** Plays what happened when the server died, for this template and for a loop inside the request. */
export function Plug() {
  const t = useWords().home.plug;
  const id = useId();
  const [moment, setMoment] = useState<Moment>("order");
  const sides = [
    ["ours", t.ours],
    ["loop", t.loop],
  ] as const;

  return (
    <div className="plug">
      <fieldset className="cluster">
        <legend>{t.when}</legend>
        {moments.map((one) => (
          <label key={one}>
            <input type="radio" name={id} checked={one === moment} onChange={() => setMoment(one)} />
            {t.moments[one]}
          </label>
        ))}
      </fieldset>
      <div className="tapes">
        {sides.map(([side, name]) => {
          const events = recording[moment][side];
          const orders = count(events, "order");
          return (
            <section key={side} className="stack" aria-label={name}>
              <h3>{name}</h3>
              <ol key={moment} className="tape">
                {events.map((event, i) => (
                  // The same event can come twice, and the list never changes while it is shown.
                  <li
                    key={`${event}${count(events.slice(0, i), event)}`}
                    className={event}
                    style={{ animationDelay: `${i * 160}ms` }}
                  >
                    {t.events[event]}
                  </li>
                ))}
              </ol>
              <div role="status">
                <dl>
                  <div className={orders > 1 ? "twice" : undefined}>
                    <dt>{t.orders}</dt>
                    <dd>{orders}</dd>
                  </div>
                  <div>
                    <dt>{t.calls}</dt>
                    <dd>{count(events, "model")}</dd>
                  </div>
                </dl>
              </div>
            </section>
          );
        })}
      </div>
      <p className="small muted">{t.note}</p>
    </div>
  );
}
