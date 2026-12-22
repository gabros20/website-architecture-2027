import { toggle } from "./plan.ts";
import { changePlan, usePlan } from "./plan-store.ts";

export function AddButton({ id, name }: { id: string; name: string }) {
  const picked = usePlan().picked.includes(id);
  return (
    <button className="button" aria-pressed={picked} onClick={() => changePlan((plan) => toggle(plan, id))}>
      Add<span className="sr"> {name}</span>
    </button>
  );
}
