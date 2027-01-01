import { useId } from "react";
import { useChange } from "../../lib/useChange.tsx";
import { useTime } from "../../lib/useTime.ts";
import { useWords } from "../../words/index.ts";
import { askMeAgain, type getAllowed } from "./functions.ts";

/** What the person allowed with "don't ask me", and the way to take it back. */
export function Allowed({ rules }: { rules: Awaited<ReturnType<typeof getAllowed>> }) {
  const words = useWords();
  const t = words.connections.allowed;
  const { change, off, wrong } = useChange();
  const id = useId();
  const { day } = useTime();
  return (
    <section className="card stack" aria-labelledby={id}>
      <h2 id={id}>{t.title}</h2>
      <p>{t.lead}</p>
      {wrong}
      <ul className="files">
        {rules.map(({ tool, until }) => (
          <li key={tool} className="cluster between">
            <div className="stack" id={id + tool}>
              <strong>{words.chat.tools[tool] ?? tool}</strong>
              <p className="small muted">{t.until(day(until))}</p>
            </div>
            <button
              className="button"
              disabled={off}
              aria-describedby={id + tool}
              onClick={() => void change(() => askMeAgain({ data: tool }))}
            >
              {t.again}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
