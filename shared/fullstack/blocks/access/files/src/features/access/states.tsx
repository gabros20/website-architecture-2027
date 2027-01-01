import { inDays, type States } from "../../lib/state.ts";
import { Mine } from "./Mine.tsx";

const right = { what: "plan:pro", from: "stripe", starts: inDays(-20), ends: inDays(10), why: null, isOn: true };
const { what: _, ...given } = right;
const credit = { ...given, kind: "picture", amount: 1200, used: 340 };

const states: States = ({ access: t }) => ({
  "Nothing yet": <Mine rights={[]} credits={[]} spent={[]} t={t} />,
  "For good, until a day, later and over": (
    <Mine
      rights={[
        right,
        { ...right, what: "course:first", from: "gift", ends: null },
        { ...right, from: "trial", starts: inDays(10), ends: null, isOn: false },
        { ...right, starts: inDays(-90), ends: inDays(-60), why: "refunded", isOn: false },
      ]}
      credits={[credit]}
      spent={[{ id: "1", kind: "picture", amount: 4, at: inDays(-1) }]}
      t={t}
    />
  ),
  "A word of the code without a sentence": (
    <Mine rights={[{ ...right, what: "feature:new", from: "partner" }]} credits={[]} spent={[]} t={t} />
  ),
});
export default states;
