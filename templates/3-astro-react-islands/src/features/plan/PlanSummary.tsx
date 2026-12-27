import type { StudioWords } from "../../words/studio.en.ts";
import { useReady } from "../../lib/ready.ts";
import { decimal, money } from "../../words/format.ts";
import { changeDays, totals, type Item } from "./plan.ts";
import { changePlan, usePlan } from "./plan-store.ts";

export function PlanSummary({ items, words }: { items: Item[]; words: StudioWords["plan"] }) {
  const plan = usePlan();
  const ready = useReady();
  const sum = totals(plan, items);
  return (
    <aside className="card stack sum" aria-live="polite">
      <h3>{words.title}</h3>
      <div className="cluster" role="group" aria-label={words.days}>
        <button
          className="button"
          disabled={!ready}
          aria-label={words.less}
          onClick={() => changePlan((p) => changeDays(p, -1))}
        >
          −
        </button>
        <strong>
          {plan.days} {plan.days === 1 ? words.oneDay : words.manyDays}
        </strong>
        <button
          className="button"
          disabled={!ready}
          aria-label={words.more}
          onClick={() => changePlan((p) => changeDays(p, 1))}
        >
          +
        </button>
      </div>
      <dl className="facts">
        <dt>{words.machines}</dt>
        <dd className="figure">{sum.count}</dd>
        <dt>{words.weight}</dt>
        <dd className="figure">{decimal(words.locale, sum.weight)} kg</dd>
        <dt>{words.cost}</dt>
        <dd className="figure" data-testid="cost">
          {money(words.locale, sum.cost)}
        </dd>
      </dl>
      <button className="button quiet" disabled={!ready} onClick={() => changePlan((p) => ({ ...p, picked: [] }))}>
        {words.clear}
      </button>
    </aside>
  );
}
