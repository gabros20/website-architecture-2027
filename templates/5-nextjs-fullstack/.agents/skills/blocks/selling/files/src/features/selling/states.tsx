import { inDays, type States } from "../../lib/state.ts";
import { Buy } from "./Buy.tsx";
import { Withdrawal } from "./Go.tsx";
import { Bought, Purchases } from "./Purchase.tsx";
import type { Shown } from "./store.server.ts";

const once = { key: "course", amount: 4900, currency: "eur", every: null };
const monthly = { ...once, key: "pro_monthly", amount: 900, every: { unit: "month", count: 1 } };
const paid: Shown = {
  number: "7K2M-Q9XD",
  product: "course",
  state: "paid",
  until: null,
  renews: false,
  gift: false,
  isMine: true,
  canManage: false,
  canWithdraw: true,
};

const states: States = ({ selling: t }) => ({
  "Paid once": <Buy product="course" offers={[once]} code="" t={t.buy} />,
  "Two prices and a code": (
    <Buy
      product="course"
      offers={[monthly, { ...monthly, key: "pro_yearly", amount: 9000, every: { unit: "year", count: 1 } }]}
      code="SPRING"
      t={t.buy}
    />
  ),
  "Not for sale": <Buy product="course" offers={[]} code="" t={t.buy} />,
  "After paying": <Bought one={paid} t={t} />,
  "After paying, as a gift": <Bought one={{ ...paid, isMine: false, gift: true }} t={t} />,
  "The money is on its way": <Bought one={{ ...paid, state: "waiting", canWithdraw: false }} t={t} />,
  "Nothing bought": <Purchases all={[]} t={t} />,
  "A plan that renews, one whose card failed, and one that is over": (
    <Purchases
      all={[
        { ...paid, until: inDays(12), renews: true, canManage: true },
        { ...paid, number: "8", state: "late", until: inDays(2), canManage: true, canWithdraw: false },
        { ...paid, number: "9", state: "over", canWithdraw: false },
      ]}
      t={t}
    />
  ),
  Withdrawing: (
    <div className="card stack">
      <Withdrawal number={paid.number} t={t.withdraw} />
    </div>
  ),
});
export default states;
