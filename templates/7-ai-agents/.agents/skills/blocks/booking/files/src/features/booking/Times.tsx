"use client";

import { useState } from "react";
import { useReady } from "../../lib/ready.ts";
import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { clockOf, dayOf, placeOf, shortDay, when } from "./booking.ts";

/** Choose a day, then a time. The time is the field "starts" of the form around it. */
export function Times({ times, zone, t }: { times: Date[]; zone: string; t: Words["booking"]["form"] }) {
  const { locale } = useLanguage();
  const isReady = useReady();
  const days = Map.groupBy(times, (time) => dayOf(time, locale, zone));
  const [chosen, setDay] = useState("");
  const day = days.has(chosen) ? chosen : [...days.keys()][0];
  const [time, setTime] = useState<Date | null>(null);
  if (!times.length) return <p className="empty">{t.none}</p>;
  // Only here, because the server doesn't know where the visitor is.
  const mine = isReady ? new Intl.DateTimeFormat().resolvedOptions().timeZone : zone;
  const isElsewhere = clockOf(times[0]!, locale, mine) !== clockOf(times[0]!, locale, zone);
  return (
    <>
      <div className="slots only-script" role="group" aria-label={t.day}>
        {[...days].map(([name, [first]]) => (
          <button
            key={name}
            type="button"
            className="slot"
            aria-pressed={name === day}
            disabled={!isReady}
            onClick={(event) => {
              // A time of the day that is no longer on the screen would be booked without anybody seeing it.
              const old = event.currentTarget.form?.querySelector<HTMLInputElement>("[name=starts]:checked");
              if (old && name !== day) old.checked = false;
              if (name !== day) setTime(null);
              setDay(name);
            }}
          >
            <small>{shortDay(first!, locale, zone)[0]} </small>
            {shortDay(first!, locale, zone)[1]}
          </button>
        ))}
      </div>
      {[...days].map(([name, open]) => (
        <fieldset className={`slots ${name === day ? "" : "other-day"}`} key={name}>
          <legend>{name}</legend>
          {open.map((one) => (
            <label className="slot" key={Number(one)}>
              <input type="radio" name="starts" value={one.toISOString()} required onChange={() => setTime(one)} />
              {clockOf(one, locale, zone)}
            </label>
          ))}
        </fieldset>
      ))}
      <p className="muted">
        {t.clock} {placeOf(zone)}
        {isElsewhere && time && (
          <>
            <br />
            {t.yours} {when({ starts: time }, locale, mine)}
          </>
        )}
      </p>
    </>
  );
}
