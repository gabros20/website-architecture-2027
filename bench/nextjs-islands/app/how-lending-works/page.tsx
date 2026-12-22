import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "How lending works | Print studio",
  description: "Reserve a machine, collect it from ten in the morning, and bring it back by six on the last day. The deposit comes back with it.",
};

export default function HowLendingWorks() {
  return (
  <div className="page section stack text">
    <h1>How lending works</h1>
    <p>You can take every machine home, by the day. Reserve it on its own page and tell us when you will come.</p>
    <h2>Collect it</h2>
    <p>Come by from ten in the morning. We show you how the machine runs, which takes about a quarter of an hour. You pay the days and the deposit, and we help you load it into the car.</p>
    <h2>Bring it back</h2>
    <p>Bring it by six on the last day. We look at it together, and you get the deposit back on the spot. If something broke while you used it as we showed you, that is on us.</p>
    <h2>Need it longer?</h2>
    <p>Write to us before the last day. If nobody has reserved the machine, you keep it and pay the extra days.</p>
    <Link className="button main" href="/plan">
      Plan a loan
    </Link>
  </div>
  );
}
