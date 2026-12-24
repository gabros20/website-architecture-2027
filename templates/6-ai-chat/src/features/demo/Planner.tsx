import { useId, useState } from "react";
import { useWords } from "../../words/index.ts";
import { DOLLAR } from "../usage/cost.ts";
import { costOfTalk, MOST, prices, sizes } from "./plan.ts";

/** What a conversation costs, with a beginning that stays the same and with one that changes. */
export function Planner() {
  const words = useWords();
  const t = words.home.plan;
  const id = useId();
  const [model, setModel] = useState(prices[0]!.id);
  const [questions, setQuestions] = useState(10);
  const [files, setFiles] = useState(true);

  const { price } = prices.find((one) => one.id === model)!;
  const [same, changes] = [true, false].map((it) => costOfTalk(price, questions, files, it)) as [number, number];
  const saved = 1 - same / changes;
  // Cents, and two digits for what costs less than ten of them.
  const dollars = (cost: number) =>
    new Intl.NumberFormat(words.intl, {
      style: "currency",
      currency: "USD",
      currencyDisplay: "narrowSymbol",
      ...(cost < 0.1 * DOLLAR && { minimumSignificantDigits: 2, maximumSignificantDigits: 2 }),
    }).format(cost / DOLLAR);
  const percent = new Intl.NumberFormat(words.intl, { style: "percent" });
  const whole = new Intl.NumberFormat(words.intl);
  const { start, question, found, answer } = sizes;

  return (
    <div className="planner">
      <div className="stack">
        <div className="field">
          <label htmlFor={`${id}-model`}>{t.model}</label>
          <select id={`${id}-model`} className="input" value={model} onChange={(e) => setModel(e.target.value)}>
            {prices.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-questions`} className="cluster between">
            {t.questions} <b aria-hidden="true">{questions}</b>
          </label>
          <input
            id={`${id}-questions`}
            type="range"
            min={1}
            max={MOST}
            value={questions}
            onChange={(e) => setQuestions(Number(e.target.value))}
          />
        </div>
        <label className="cluster">
          <input type="checkbox" checked={files} onChange={(e) => setFiles(e.target.checked)} />
          {t.files}
        </label>
      </div>
      <div className="stack">
        <dl className="bars">
          {(
            [
              [t.changes, changes, ""],
              [t.same, same, t.ours],
            ] as const
          ).map(([label, cost, hint]) => (
            <div key={label} className={hint && "ours"}>
              <dt>
                {label}
                {hint && <span className="small muted"> {hint}</span>}
              </dt>
              <dd>
                {dollars(cost)}
                <i style={{ inlineSize: `${(100 * cost) / Math.max(same, changes)}%` }} />
              </dd>
            </div>
          ))}
        </dl>
        <p role="status">{saved > 0.005 ? t.saved(percent.format(saved)) : t.nothing}</p>
      </div>
      <p className="small muted">
        {t.note({
          start: whole.format(start),
          question: whole.format(question),
          found: whole.format(found),
          answer: whole.format(answer),
        })}
      </p>
    </div>
  );
}
