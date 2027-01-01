"use client";

import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { Go } from "./Go.tsx";
import { dayOf } from "./selling.ts";
import type { Shown } from "./store.server.ts";
import { To } from "./To.tsx";

const COLORS = { open: "", left: "", waiting: "warning", paid: "success", late: "danger", over: "" };

/** One purchase: what it is, how it is, and what somebody can do with it. */
export function Purchase({ one, isOwn, t }: { one: Shown; isOwn: boolean; t: Words["selling"] }) {
  const { locale } = useLanguage();
  const { number, product, state, until, renews } = one;
  return (
    <article className="card stack readable">
      <h2>{t.products[product].title}</h2>
      <p className="cluster">
        <span className={`badge ${COLORS[state]}`}>{t.states[state]}</span>
        {until && state !== "over" && (
          <span className="muted">
            {renews ? t.renews : t.ends} {dayOf(until, locale)}
          </span>
        )}
      </p>
      {state === "late" && <p>{t.late}</p>}
      <p className="muted small">
        {t.number} {number}
      </p>
      {isOwn && one.canManage && <Go act="manage" label={t.manage} fields={{ number }} />}
      {one.canWithdraw && (
        <p>
          <To path={`/withdraw?number=${number}`}>{t.withdraw.title}</To>
        </p>
      )}
    </article>
  );
}

/** What comes after the payment, and what somebody finds there much later. */
export function Bought({ one, t }: { one: Shown; t: Words["selling"] }) {
  const isPaid = one.state === "paid";
  if (one.state === "over" || one.state === "late")
    return (
      <>
        <h1>{one.state === "over" ? t.bought.ended : t.states.late}</h1>
        <Purchase one={one} isOwn={false} t={t} />
      </>
    );
  const text = isPaid
    ? one.isMine
      ? "mine"
      : one.gift
        ? "gift"
        : "guest"
    : one.state === "waiting"
      ? "waiting"
      : "open";
  return (
    <>
      <h1>{isPaid ? t.bought.title : t.bought.notYet}</h1>
      <p className="lead">{t.bought[text]}</p>
      <Purchase one={one} isOwn={false} t={t} />
      {isPaid && one.isMine && (
        <p>
          <To path="/purchases" className="button">
            {t.mine.title}
          </To>
        </p>
      )}
    </>
  );
}

export const Purchases = ({ all, t }: { all: Shown[]; t: Words["selling"] }) =>
  all.length ? (
    all.map((one) => <Purchase one={one} isOwn t={t} key={one.number} />)
  ) : (
    <p className="empty">{t.mine.none}</p>
  );
