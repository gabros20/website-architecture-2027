import { inDays, type States } from "../../lib/state.ts";
import { Keys } from "./Keys.tsx";

const key = {
  id: "1",
  name: "Nightly report",
  may: "read",
  createdAt: inDays(-5),
  endsAt: inDays(25),
  usedAt: inDays(-1),
  isOver: false,
} as const;

const states: States = ({ keys: t }) => ({
  "No key yet": <Keys keys={[]} isFresh t={t} />,
  "Two keys, one is over, and the login is old": (
    <Keys keys={[key, { ...key, id: "2", endsAt: inDays(-2), usedAt: null, isOver: true }]} isFresh={false} t={t} />
  ),
});
export default states;
