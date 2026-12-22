/** The loan plan: plain data and pure functions, no DOM. The same file works on every template. */
export interface Item {
  id: string;
  /** Euros a day. */
  day: number;
  /** Kilograms. */
  weight: number;
}

export interface Plan {
  picked: string[];
  days: number;
}

export const emptyPlan: Plan = { picked: [], days: 2 };

export const toggle = (plan: Plan, id: string): Plan => ({
  ...plan,
  picked: plan.picked.includes(id) ? plan.picked.filter((x) => x !== id) : [...plan.picked, id],
});

export const changeDays = (plan: Plan, by: number): Plan => ({
  ...plan,
  days: Math.min(30, Math.max(1, plan.days + by)),
});

export function totals(plan: Plan, items: Item[]) {
  const chosen = items.filter((i) => plan.picked.includes(i.id));
  return {
    count: chosen.length,
    cost: chosen.reduce((sum, i) => sum + i.day, 0) * plan.days,
    weight: chosen.reduce((sum, i) => sum + i.weight, 0),
  };
}

/** Reads a saved plan. Anything that is not a plan becomes an empty one. */
export function parsePlan(text: string | null): Plan {
  try {
    const { picked, days } = JSON.parse(text ?? "") as Partial<Plan>;
    if (Array.isArray(picked) && Number.isInteger(days))
      return changeDays({ picked: picked.map(String), days: days! }, 0);
  } catch {}
  return emptyPlan;
}
