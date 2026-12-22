import { toggle } from "./plan.ts";
import { changePlan, usePlan } from "./plan-store.ts";

export function AddButton({ id, name, label }: { id: string; name: string; label: string }) {
  const picked = usePlan().picked.includes(id);
  return (
    <button className="button" aria-pressed={picked} onClick={() => changePlan((plan) => toggle(plan, id))}>
      {label}
      <span className="sr"> {name}</span>
    </button>
  );
}
