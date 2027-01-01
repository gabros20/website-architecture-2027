import { Link } from "@tanstack/react-router";
import { useWords } from "../../words/index.ts";
import { type Spent, total } from "../usage/cost.ts";
import { useMoney } from "../usage/money.ts";
import type { Status } from "../chat/part.ts";
import { timeline, type ModelStep, type ToolStep, type Trace } from "./trace.ts";

const colour: Partial<Record<Status, string>> = {
  done: "success",
  waiting: "warning",
  modelDown: "danger",
  refused: "danger",
  interrupted: "danger",
};

export function State({ status }: { status: Status }) {
  return <span className={`badge ${colour[status] ?? ""}`}>{useWords().activity.states[status]}</span>;
}

/** Numbers the way the language of the page writes them. */
export function useFormats() {
  const { intl } = useWords();
  const unit = (name: string, digits: number) =>
    new Intl.NumberFormat(intl, { style: "unit", unit: name, maximumFractionDigits: digits });
  const { spent } = useMoney();
  const [parts, seconds, minutes] = [unit("millisecond", 0), unit("second", 1), unit("minute", 0)];
  const whole = new Intl.NumberFormat(intl);
  return {
    whole: (n: number) => whole.format(n),
    spent,
    time: (ms: number) =>
      ms < 1_000 ? parts.format(ms) : ms < 90_000 ? seconds.format(ms / 1_000) : minutes.format(ms / 60_000),
  };
}

/** One answer, step by step: what was called, how long it took and what it cost. */
export function Activity({ trace: { title, thread, status, steps } }: { trace: Trace }) {
  const t = useWords().activity;
  const { time, spent } = useFormats();
  const { worked, places } = timeline(steps);
  const paid = total(steps.flatMap<Spent>((step) => (step.kind === "model" ? [step] : step.helpers)));
  return (
    <>
      <p className="small">
        <Link to="/assistant/runs">{t.all}</Link>
      </p>
      <h1>{title}</h1>
      <p className="cluster">
        <State status={status} />
        <span>{`${t.worked}: ${time(worked)}`}</span>
        <span>{`${t.cost}: ${spent(paid)}`}</span>
        <Link to="/chat/$id" params={{ id: thread }}>
          {t.conversation}
        </Link>
      </p>
      {steps.length ? (
        <ol className="trace">
          {steps.map((step, i) => (
            <li key={step.id} className="stack">
              {step.kind === "model" ? <Model step={step} /> : <Tool step={step} />}
              <svg viewBox="0 0 1000 4" preserveAspectRatio="none" className={step.failed ? "danger" : ""} aria-hidden>
                <rect
                  x={places[i]!.from * 1000}
                  width={Math.max(4, (places[i]!.to - places[i]!.from) * 1000)}
                  height="4"
                />
              </svg>
            </li>
          ))}
        </ol>
      ) : (
        <p className="empty">{t.nothing}</p>
      )}
    </>
  );
}

const lasted = (step: { start: Date; end: Date }) => step.end.getTime() - step.start.getTime();

function Model({ step }: { step: ModelStep }) {
  const t = useWords().activity;
  const { whole, spent, time } = useFormats();
  const { fresh, cached, written, output } = step.tokens;
  return (
    <>
      <h2 className="cluster between">
        <span>{t.tasks[step.task ?? "answer"]}</span>
        <span className="muted">{time(lasted(step))}</span>
      </h2>
      <p className="small muted">
        {step.failed && <strong>{t.failed} </strong>}
        {[
          step.model,
          t.read(whole(fresh + cached + written)),
          cached > 0 && t.cached(whole(cached)),
          t.wrote(whole(output)),
          step.first !== null && t.first(time(step.first)),
          spent(step),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </>
  );
}

function Tool({ step }: { step: ToolStep }) {
  const words = useWords();
  const t = words.activity;
  const { time, spent } = useFormats();
  return (
    <>
      <h2 className="cluster between">
        <span>{words.chat.tools[step.tool] ?? step.tool}</span>
        <span className="muted">{time(lasted(step))}</span>
      </h2>
      <p className="small muted">{[t.calls[step.status], step.about].filter(Boolean).join(" · ")}</p>
      {step.helpers.length > 0 && (
        <ul className="small">
          {step.helpers.map(({ title, run, ...its }) => (
            <li key={run}>
              <Link to="/assistant/runs/$id" params={{ id: run }}>
                {title}
              </Link>{" "}
              <span className="muted">{spent(its)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
