"use client";

import { useLanguage, useProblem } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { when } from "./booking.ts";
import type { asGuest } from "./store.server.ts";
import { Times } from "./Times.tsx";

interface Props {
  link: string;
  booking: NonNullable<Awaited<ReturnType<typeof asGuest>>>;
  t: Words["booking"];
}
/** What a guest sees behind the link in their mail. Plain forms, so it works in any browser and without scripts. */
export function GuestBooking({ link, booking: { offer, state, isOpen, starts, ends, zone, times }, t }: Props) {
  const { locale } = useLanguage();
  const say = useProblem();
  const { title } = t.offers[offer as keyof typeof t.offers] ?? { title: offer };
  const action = `/api/booking/${link}`;
  return (
    <>
      <h1>{title}</h1>
      {["taken", "over", "failed", "internal"].map((problem) => (
        <p className="notice danger came-back" id={problem} key={problem}>
          {say(problem)}
        </p>
      ))}
      <p className="lead">{when({ starts, ends }, locale, zone)}</p>
      <p>
        <span className={`badge ${{ booked: "success", asked: "warning", cancelled: "danger" }[state]}`}>
          {t.guest[state]}
        </span>
      </p>
      {state !== "cancelled" && !isOpen && <p>{t.guest.over}</p>}
      {isOpen && times.length > 0 && (
        <form className="card stack readable" method="post" action={action}>
          <h2>{t.guest.move}</h2>
          <p className="muted">{t.guest.moveText}</p>
          <input type="hidden" name="act" value="move" />
          <Times times={times} zone={zone} t={t.form} />
          <div className="cluster">
            <button className="button main">{t.guest.moveNow}</button>
          </div>
        </form>
      )}
      {isOpen && (
        <form className="card stack readable" method="post" action={action}>
          <h2>{t.guest.cancel}</h2>
          <p className="muted">{t.guest.cancelText}</p>
          <input type="hidden" name="act" value="cancel" />
          <div className="cluster">
            <button className="button">{t.guest.cancelNow}</button>
          </div>
        </form>
      )}
    </>
  );
}
