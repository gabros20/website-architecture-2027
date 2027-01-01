import { inDays, type States } from "../../lib/state.ts";
import { Stuck } from "./Stuck.tsx";

const job = {
  id: "1",
  kind: "giveBack",
  data: JSON.stringify({ purchase: "a1b2", amount: 4900 }, null, 2),
  due: inDays(-4),
  runAt: null,
  tries: 14,
  error: "Error: Stripe answered 503",
  isHarmless: false,
};

const states: States = ({ mend: t }) => ({
  "Nothing is stuck": <Stuck rows={[]} t={t} />,
  "One that may happen twice, one that does no harm": (
    <Stuck
      rows={[
        job,
        {
          ...job,
          id: "2",
          kind: "clean",
          data: JSON.stringify({ text: "a".repeat(200) }, null, 2),
          runAt: inDays(1),
          tries: 3,
          error: `TypeError: fetch failed at https://example.com/${"b".repeat(90)}`,
          isHarmless: true,
        },
      ]}
      t={t}
    />
  ),
});
export default states;
