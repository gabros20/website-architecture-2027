import { changeDays, totals, type Item } from "./plan.ts";
import { changePlan, usePlan } from "./plan-store.ts";

export function PlanSummary({ items }: { items: Item[] }) {
  const plan = usePlan();
  const sum = totals(plan, items);
  return (
    <aside className="card stack sum" aria-live="polite">
      <h3>Your plan</h3>
      <div className="cluster" role="group" aria-label="Days">
        <button className="button" aria-label="One day less" onClick={() => changePlan((p) => changeDays(p, -1))}>
          −
        </button>
        <strong>
          {plan.days} {plan.days === 1 ? "day" : "days"}
        </strong>
        <button className="button" aria-label="One day more" onClick={() => changePlan((p) => changeDays(p, 1))}>
          +
        </button>
      </div>
      <dl className="facts">
        <dt>Machines</dt>
        <dd className="figure">{sum.count}</dd>
        <dt>Weight</dt>
        <dd className="figure">{sum.weight.toFixed(1)} kg</dd>
        <dt>Cost</dt>
        <dd className="figure" data-testid="cost">
          €{sum.cost}
        </dd>
      </dl>
      <button className="button quiet" onClick={() => changePlan((p) => ({ ...p, picked: [] }))}>
        Clear the plan
      </button>
    </aside>
  );
}
